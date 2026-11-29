package main

import (
	"bytes"
	"encoding/json"
	"errors"
	"flag"
	"go/ast"
	"go/parser"
	"go/token"
	"io"
	"maps"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"reflect"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"testing"

	"gopkg.in/yaml.v3"
)

// The contract the demo's fake gateway (src/mock-broker/gateway/) is held to.
// testdata/contract/ holds a seed (users, connections, the settings the gateway
// starts with and the client address), request cases with the answers (the
// status, the body and, where a step lists them, headers; a step that reaches
// a broker scripts its answer and pins the URL the gateway asked for),
// validation vectors (with the glob vectors rbac_test.go runs) and the sign-in
// throttle vectors (throttle_test.go). These tests prove the real gateway
// gives exactly those answers; tests/mock-broker/gateway/contract.test.ts
// proves the fake gives the same ones from the same files. After a deliberate
// change to the gateway,
//
//	go test -run Contract -update .
//
// rewrites the answers in cases.json from the real gateway; the fake must then
// be brought in line. It writes only the answers that changed, each on one
// line, and keeps every other byte of the file: the layout a person gave it
// and the rev tokens in the request bodies.

var updateContract = flag.Bool("update", false, "rewrite testdata/contract/cases.json and error-codes.json from the real gateway")

const contractDir = "testdata/contract"

// contractStores is the seed's users and connections as the store files hold
// them (plaintext passwords here; hashed before they are written).
type contractStores struct {
	Users       []userRec `yaml:"msg-utility-users"`
	Connections []connRec `yaml:"msg-utility-connections"`
}

// contractEnv is the rest of the seed.
type contractEnv struct {
	Settings json.RawMessage `json:"settings"`
	Client   string          `json:"client"`
}

// contractUpstream is the broker's side of a step that reaches one: what it
// answers (a status, headers and a body, or an error in place of an answer)
// and the URL the gateway asked it for.
type contractUpstream struct {
	URL     string            `json:"url"`
	Status  int               `json:"status,omitempty"`
	Headers map[string]string `json:"headers,omitempty"`
	Body    string            `json:"body,omitempty"`
	Error   string            `json:"error,omitempty"`
}

// contractStep is one request and the answer. Headers lists response headers
// to compare, "" for one that must be absent.
type contractStep struct {
	As         string            `json:"as,omitempty"`
	MustChange bool              `json:"mustChange,omitempty"`
	Method     string            `json:"method"`
	Path       string            `json:"path"`
	Body       json.RawMessage   `json:"body,omitempty"`
	Raw        string            `json:"raw,omitempty"`
	Upstream   *contractUpstream `json:"upstream,omitempty"`
	Status     int               `json:"status"`
	Headers    map[string]string `json:"headers,omitempty"`
	Response   json.RawMessage   `json:"response"`
}

type contractCase struct {
	Name  string         `json:"name"`
	Steps []contractStep `json:"steps"`
}

type contractCases struct {
	Cases []contractCase `json:"cases"`
}

func readContract(t *testing.T, name string) []byte {
	t.Helper()
	data, err := os.ReadFile(filepath.Join(contractDir, name))
	if err != nil {
		t.Fatal(err)
	}
	return data
}

// loadContractSeed reads seed.json twice: the stores through YAML (a JSON
// document is YAML, and the store structs carry the YAML names), the rest
// through JSON.
func loadContractSeed(t *testing.T) (contractStores, contractEnv) {
	t.Helper()
	data := readContract(t, "seed.json")
	var st contractStores
	if err := yaml.Unmarshal(data, &st); err != nil {
		t.Fatalf("seed.json: %v", err)
	}
	var env contractEnv
	if err := json.Unmarshal(data, &env); err != nil {
		t.Fatalf("seed.json: %v", err)
	}
	if len(st.Users) == 0 || len(st.Connections) == 0 || len(env.Settings) == 0 || env.Client == "" {
		t.Fatal("seed.json: users, connections, settings and client are all required")
	}
	return st, env
}

// scriptedUpstream is the broker behind the contract: the step being run
// says what it answers (next), and the URL the gateway asked for is kept for
// the step to check. A call no step scripted answers with an error, which the
// step's expected answer then does not match.
type scriptedUpstream struct {
	next *contractUpstream
	url  string
}

func (u *scriptedUpstream) RoundTrip(r *http.Request) (*http.Response, error) {
	u.url = r.URL.String()
	a := u.next
	switch {
	case a == nil:
		return nil, errors.New("contract: the step scripts no broker answer")
	case a.Error != "":
		return nil, errors.New(a.Error)
	}
	h := http.Header{}
	for k, v := range a.Headers {
		h.Set(k, v)
	}
	return &http.Response{StatusCode: a.Status, Header: h, Body: io.NopCloser(strings.NewReader(a.Body)), Request: r}, nil
}

// newContractEnv is the managed gateway over the seed's stores, its brokers
// the scripted one.
func newContractEnv(t *testing.T, st contractStores) (*managedEnv, *scriptedUpstream) {
	t.Helper()
	f := bootstrapFixture(t)
	if err := os.WriteFile(f.keyPath, []byte(testStoreKeyHex+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	users := slices.Clone(st.Users)
	for i := range users {
		users[i].Password = mustHash(t, f.h, users[i].Password)
	}
	u, err := yaml.Marshal(seedUsersDoc(users))
	if err != nil {
		t.Fatal(err)
	}
	c, err := yaml.Marshal(seedConnsDoc(st.Connections))
	if err != nil {
		t.Fatal(err)
	}
	f.writeUsers(t, string(u))
	f.writeConns(t, string(c))
	up := &scriptedUpstream{}
	return newManagedEnvFrom(t, f, nil, up), up
}

// contractNormalize replaces what differs between runs: a backup's next run
// follows the clock, an export is sealed with a fresh salt and nonce, a
// settings rev (the real gateway's keyed checksum, the fake's counter) is any
// non-empty string, and a certificate's fields are what its X.509 holds, which
// the fake cannot read (contractNormalizeCerts).
func contractNormalize(v any) any {
	if m, ok := v.(map[string]any); ok {
		if _, ok := m["nextRun"].(string); ok {
			m["nextRun"] = "<time>"
		}
		for _, k := range []string{"filename", "content"} {
			if _, ok := m[k]; ok {
				m[k] = "<file>"
			}
		}
	}
	contractNormalizeRevs(v)
	contractNormalizeCerts(v)
	return v
}

var (
	contractFingerprint = regexp.MustCompile(`^([0-9A-F]{2}:){31}[0-9A-F]{2}$`)
	contractUTCTime     = regexp.MustCompile(`^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}Z$`)
)

// contractNormalizeCerts describes every certificate object (one with a
// subject, an issuer and a sha256, at any depth) by its shape alone: names are
// "<names>" for a list of strings, a subject or issuer "<name>" for a
// non-empty string, a fingerprint "<fingerprint>" when it is upper-case hex
// pairs joined by colons, a time "<time>" when it is RFC 3339 UTC, a flag
// "<bool>" for a boolean. A value of another shape is left as it is, so it
// fails to match the golden.
func contractNormalizeCerts(v any) {
	switch x := v.(type) {
	case map[string]any:
		_, subject := x["subject"]
		_, issuer := x["issuer"]
		_, sum := x["sha256"]
		if subject && issuer && sum {
			contractNormalizeCert(x)
			return
		}
		for _, e := range x {
			contractNormalizeCerts(e)
		}
	case []any:
		for _, e := range x {
			contractNormalizeCerts(e)
		}
	}
}

func contractNormalizeCert(c map[string]any) {
	for _, k := range []string{"subject", "issuer"} {
		if s, ok := c[k].(string); ok && s != "" {
			c[k] = "<name>"
		}
	}
	if list, ok := c["names"].([]any); ok && contractAllStrings(list) {
		c["names"] = "<names>"
	}
	if s, ok := c["sha256"].(string); ok && contractFingerprint.MatchString(s) {
		c["sha256"] = "<fingerprint>"
	}
	for _, k := range []string{"notBefore", "notAfter"} {
		if s, ok := c[k].(string); ok && contractUTCTime.MatchString(s) {
			c[k] = "<time>"
		}
	}
	for _, k := range []string{"selfSigned", "expired"} {
		if _, ok := c[k].(bool); ok {
			c[k] = "<bool>"
		}
	}
}

func contractAllStrings(list []any) bool {
	for _, e := range list {
		if _, ok := e.(string); !ok {
			return false
		}
	}
	return true
}

// contractNormalizeRevs turns every string "rev" and the settings entry of a
// "basis" into "<rev>", at any depth. An empty one is left as it is, so it
// fails to match the golden's "<rev>": the contract is "a non-empty string".
// A numeric rev (a user, a connection, the schedule) is compared as it is.
func contractNormalizeRevs(v any) {
	switch x := v.(type) {
	case map[string]any:
		for k, e := range x {
			if s, ok := e.(string); ok && s != "" && k == "rev" {
				x[k] = "<rev>"
				continue
			}
			if b, ok := e.(map[string]any); ok && k == "basis" {
				if s, ok := b["settings"].(string); ok && s != "" {
					b["settings"] = "<rev>"
				}
			}
			contractNormalizeRevs(e)
		}
	case []any:
		for _, e := range x {
			contractNormalizeRevs(e)
		}
	}
}

// A request body names the settings rev with a token, because the real
// gateway's rev is a checksum no file can hold: contractRevToken is the rev
// as it stands when the step runs, contractRevStartToken the rev the case
// began with (the one an admin read before another admin saved).
const (
	contractRevToken      = `"<settings-rev>"`
	contractRevStartToken = `"<settings-rev-at-start>"`
)

// contractSettingsRev is the settings rev now, read as the page reads it.
func (e *managedEnv) contractSettingsRev(t *testing.T, client string) string {
	t.Helper()
	rec := e.contractDo(contractStep{Method: http.MethodGet, Path: "/managed/settings"}, client, e.cookie("admin", false))
	var got struct {
		Rev string `json:"rev"`
	}
	if rec.Code != http.StatusOK || json.Unmarshal(rec.Body.Bytes(), &got) != nil || got.Rev == "" {
		t.Fatalf("GET /managed/settings for its rev: %d %s", rec.Code, rec.Body.String())
	}
	return got.Rev
}

// contractResolveBody is body with the rev tokens replaced: start is the rev
// at the case's start, current reads the rev now (only when a token needs it).
func contractResolveBody(body json.RawMessage, current func() string, start string) json.RawMessage {
	quote := func(s string) []byte {
		q, _ := json.Marshal(s)
		return q
	}
	if bytes.Contains(body, []byte(contractRevStartToken)) {
		body = bytes.ReplaceAll(body, []byte(contractRevStartToken), quote(start))
	}
	if bytes.Contains(body, []byte(contractRevToken)) {
		body = bytes.ReplaceAll(body, []byte(contractRevToken), quote(current()))
	}
	return body
}

func decodeAny(t *testing.T, data []byte) any {
	t.Helper()
	if len(bytes.TrimSpace(data)) == 0 {
		return nil
	}
	var v any
	if err := json.Unmarshal(data, &v); err != nil {
		t.Fatalf("not JSON: %q", data)
	}
	return v
}

type contractSession struct {
	user       string
	mustChange bool
}

func (e *managedEnv) contractDo(s contractStep, client string, c *http.Cookie) *httptest.ResponseRecorder {
	var body io.Reader
	switch {
	case s.Raw != "":
		body = strings.NewReader(s.Raw)
	case len(s.Body) > 0:
		body = bytes.NewReader(s.Body)
	}
	req := httptest.NewRequest(s.Method, "https://gw.example"+s.Path, body)
	req.RemoteAddr = net.JoinHostPort(client, "5000")
	switch {
	case s.Raw != "":
		req.Header.Set("Content-Type", "application/xml")
	case len(s.Body) > 0:
		req.Header.Set("Content-Type", "application/json")
	}
	if c != nil {
		req.AddCookie(c)
	}
	rec := httptest.NewRecorder()
	e.root.ServeHTTP(rec, req)
	return rec
}

// Each case runs on a fresh gateway over the seed. Every session a case names
// is opened before its first step, so a step after a revocation uses the
// cookie the user already held.
func TestContract_Cases(t *testing.T) {
	st, env := loadContractSeed(t)
	var cases contractCases
	dec := json.NewDecoder(bytes.NewReader(readContract(t, "cases.json")))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&cases); err != nil {
		t.Fatalf("cases.json: %v", err)
	}
	if len(cases.Cases) == 0 {
		t.Fatal("cases.json holds no case")
	}
	seen := map[string]bool{}
	for ci := range cases.Cases {
		cs := &cases.Cases[ci]
		if seen[cs.Name] || len(cs.Steps) == 0 {
			t.Fatalf("case %q: names are unique and every case has a step", cs.Name)
		}
		seen[cs.Name] = true
		t.Run(cs.Name, func(t *testing.T) {
			e, up := newContractEnv(t, st)
			cookies := map[contractSession]*http.Cookie{}
			for _, s := range cs.Steps {
				if k := (contractSession{s.As, s.MustChange}); s.As != "" && cookies[k] == nil {
					cookies[k] = e.cookie(s.As, s.MustChange)
				}
			}
			start := ""
			for _, s := range cs.Steps {
				if bytes.Contains(s.Body, []byte(contractRevStartToken)) {
					start = e.contractSettingsRev(t, env.Client)
					break
				}
			}
			for si := range cs.Steps {
				s := &cs.Steps[si]
				up.next, up.url = s.Upstream, ""
				sent := *s
				sent.Body = contractResolveBody(s.Body, func() string { return e.contractSettingsRev(t, env.Client) }, start)
				rec := e.contractDo(sent, env.Client, cookies[contractSession{s.As, s.MustChange}])
				got := contractNormalize(decodeAny(t, rec.Body.Bytes()))
				if *updateContract {
					s.Status = rec.Code
					s.Response, _ = json.Marshal(got) // nil marshals to null
					for k := range s.Headers {
						s.Headers[k] = rec.Header().Get(k)
					}
					if s.Upstream != nil {
						s.Upstream.URL = up.url
					}
					continue
				}
				want := decodeAny(t, s.Response)
				if rec.Code != s.Status || !reflect.DeepEqual(got, want) {
					t.Errorf("step %d, %s %s as %q: want %d %s, got %d %s",
						si+1, s.Method, s.Path, s.As, s.Status, s.Response, rec.Code, rec.Body.String())
				}
				for k, v := range s.Headers {
					if g := rec.Header().Get(k); g != v {
						t.Errorf("step %d, %s %s: header %s: want %q, got %q", si+1, s.Method, s.Path, k, v, g)
					}
				}
				if s.Upstream != nil && up.url != s.Upstream.URL {
					t.Errorf("step %d, %s %s: the broker was asked for %q, want %q", si+1, s.Method, s.Path, up.url, s.Upstream.URL)
				}
			}
		})
	}
	if *updateContract {
		file := readContract(t, "cases.json")
		var before contractCases
		if err := json.Unmarshal(file, &before); err != nil {
			t.Fatal(err)
		}
		out, err := contractRewrite(file, before, cases)
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(contractDir, "cases.json"), out, 0o644); err != nil {
			t.Fatal(err)
		}
	}
}

// contractSpan is where one JSON value sits in cases.json: file[from:to].
type contractSpan struct{ from, to int }

// contractStepSpans is where a step's answer sits: the values of "status",
// "response" and "headers", and of the upstream's "url". A key the step does
// not write has an empty span.
type contractStepSpans struct{ status, response, headers, upstreamURL contractSpan }

// contractAnswerSpans finds the answer of every step in file, in file order.
func contractAnswerSpans(file []byte) ([]contractStepSpans, error) {
	const step = "/cases/#/steps/#"
	dec := json.NewDecoder(bytes.NewReader(file))
	var steps []contractStepSpans
	var value func(path string) (contractSpan, error)
	value = func(path string) (contractSpan, error) {
		// Between two tokens a document holds only white space, a comma or a colon.
		from := int(dec.InputOffset())
		for from < len(file) && strings.IndexByte(" \t\r\n,:", file[from]) >= 0 {
			from++
		}
		tok, err := dec.Token()
		if err != nil {
			return contractSpan{}, err
		}
		switch tok {
		case json.Delim('{'):
			if path == step {
				steps = append(steps, contractStepSpans{})
			}
			for dec.More() {
				key, err := dec.Token()
				if err != nil {
					return contractSpan{}, err
				}
				member := path + "/" + key.(string)
				at, err := value(member)
				if err != nil {
					return contractSpan{}, err
				}
				switch member {
				case step + "/status":
					steps[len(steps)-1].status = at
				case step + "/response":
					steps[len(steps)-1].response = at
				case step + "/headers":
					steps[len(steps)-1].headers = at
				case step + "/upstream/url":
					steps[len(steps)-1].upstreamURL = at
				}
			}
		case json.Delim('['):
			for dec.More() {
				if _, err := value(path + "/#"); err != nil {
					return contractSpan{}, err
				}
			}
		default:
			return contractSpan{from, int(dec.InputOffset())}, nil
		}
		if _, err := dec.Token(); err != nil { // the closing brace or bracket
			return contractSpan{}, err
		}
		return contractSpan{from, int(dec.InputOffset())}, nil
	}
	if _, err := value(""); err != nil {
		return nil, err
	}
	return steps, nil
}

// contractSpaced is v as one line of JSON in the layout cases.json is written
// in by hand ({ "a": 1, "b": [true, null] }), with <, > and & as they are:
// json.Marshal writes them as \u003c escapes, which the rev tokens of a
// request body are not matched through.
func contractSpaced(v any) string {
	switch x := v.(type) {
	case map[string]any:
		if len(x) == 0 {
			return "{}"
		}
		parts := make([]string, 0, len(x))
		for _, k := range slices.Sorted(maps.Keys(x)) {
			parts = append(parts, contractSpaced(k)+": "+contractSpaced(x[k]))
		}
		return "{ " + strings.Join(parts, ", ") + " }"
	case []any:
		parts := make([]string, len(x))
		for i, item := range x {
			parts[i] = contractSpaced(item)
		}
		return "[" + strings.Join(parts, ", ") + "]"
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	_ = enc.Encode(v) // a string, a number, a bool or nil always encodes
	return strings.TrimSuffix(buf.String(), "\n")
}

// contractRewrite is file with the answer of every step that differs between
// before (what the file holds) and after (what the gateway answered) written
// in place, a response on one line. Every other byte is kept. It refuses, and
// returns no file, when a changed answer has no key in the file to hold it or
// when the result does not read back as after.
func contractRewrite(file []byte, before, after contractCases) ([]byte, error) {
	spans, err := contractAnswerSpans(file)
	if err != nil {
		return nil, err
	}
	decoded := func(raw json.RawMessage) any {
		var v any
		_ = json.Unmarshal(raw, &v) // nil for a step that writes no response
		return v
	}
	type edit struct {
		at   contractSpan
		text string
	}
	var edits []edit
	n := 0
	for ci, cs := range before.Cases {
		for si, was := range cs.Steps {
			if n >= len(spans) {
				return nil, errors.New("cases.json holds fewer steps than its cases list")
			}
			now, at := after.Cases[ci].Steps[si], spans[n]
			n++
			put := func(span contractSpan, key, text string) error {
				if span.from == span.to {
					return errors.New("case " + strconv.Quote(cs.Name) + ", step " + strconv.Itoa(si+1) +
						": the answer changed and the step has no \"" + key + "\" key to hold it; add the key by hand")
				}
				edits = append(edits, edit{span, text})
				return nil
			}
			if was.Status != now.Status {
				if err := put(at.status, "status", strconv.Itoa(now.Status)); err != nil {
					return nil, err
				}
			}
			if got := decoded(now.Response); !reflect.DeepEqual(decoded(was.Response), got) {
				if err := put(at.response, "response", contractSpaced(got)); err != nil {
					return nil, err
				}
			}
			if !maps.Equal(was.Headers, now.Headers) {
				headers := map[string]any{}
				for k, v := range now.Headers {
					headers[k] = v
				}
				if err := put(at.headers, "headers", contractSpaced(headers)); err != nil {
					return nil, err
				}
			}
			if was.Upstream != nil && now.Upstream != nil && was.Upstream.URL != now.Upstream.URL {
				if err := put(at.upstreamURL, "url", contractSpaced(now.Upstream.URL)); err != nil {
					return nil, err
				}
			}
		}
	}

	// From the end of the file backwards, so an edit never moves a span still to be written.
	slices.SortFunc(edits, func(a, b edit) int { return b.at.from - a.at.from })
	out := slices.Clone(file)
	for _, e := range edits {
		out = slices.Concat(out[:e.at.from], []byte(e.text), out[e.at.to:])
	}

	var check contractCases
	if err := json.Unmarshal(out, &check); err != nil {
		return nil, err
	}
	for ci, cs := range after.Cases {
		for si, now := range cs.Steps {
			got, was := check.Cases[ci].Steps[si], before.Cases[ci].Steps[si]
			sameURL := (got.Upstream == nil) == (now.Upstream == nil) && (got.Upstream == nil || got.Upstream.URL == now.Upstream.URL)
			if got.Status != now.Status || !maps.Equal(got.Headers, now.Headers) || !sameURL ||
				!reflect.DeepEqual(decoded(got.Response), decoded(now.Response)) || !bytes.Equal(got.Body, was.Body) {
				return nil, errors.New("case " + strconv.Quote(cs.Name) + ", step " + strconv.Itoa(si+1) + ": the rewritten file does not read back as the new answer")
			}
		}
	}
	return out, nil
}

// -update rewrites the answers that changed and nothing else: the layout of
// the file and the rev tokens of the request bodies stay as they are.
func TestContract_UpdateRewritesOnlyChangedAnswers(t *testing.T) {
	file := []byte(`{
  "cases": [
    {
      "name": "one",
      "steps": [
        { "as": "admin", "method": "PUT", "path": "/managed/settings", "body": { "rev": "<settings-rev>", "status": 1 }, "status": 200, "response": { "rev": "<rev>" } },
        {
          "method": "GET", "path": "/proxy/x", "status": 502,
          "upstream": { "url": "https://old.example/x", "status": 500 },
          "headers": { "Content-Type": "text/plain" },
          "response": {
            "error": "upstream",
            "status": 500
          }
        },
        { "method": "POST", "path": "/managed/logout", "status": 204, "response": null },
        { "method": "GET", "path": "/managed/nothing", "status": 204 }
      ]
    }
  ]
}
`)
	read := func() contractCases {
		var c contractCases
		if err := json.Unmarshal(file, &c); err != nil {
			t.Fatal(err)
		}
		return c
	}
	before := read()

	same, err := contractRewrite(file, before, read())
	if err != nil || !bytes.Equal(same, file) {
		t.Fatalf("no answer changed: want the file as it is, got %v\n%s", err, same)
	}

	after := read()
	s := &after.Cases[0].Steps[1]
	s.Status = 404
	s.Response, _ = json.Marshal(map[string]any{"none": map[string]any{}, "items": []any{"<a>", 1, true, nil}, "error": "not_found"})
	s.Headers["Content-Type"] = "application/json"
	s.Upstream.URL = "https://new.example/x?a=1&b=2"
	got, err := contractRewrite(file, before, after)
	if err != nil {
		t.Fatal(err)
	}
	want := strings.NewReplacer(
		`"status": 502`, `"status": 404`,
		`https://old.example/x`, `https://new.example/x?a=1&b=2`,
		`"text/plain"`, `"application/json"`,
		"{\n            \"error\": \"upstream\",\n            \"status\": 500\n          }", `{ "error": "not_found", "items": ["<a>", 1, true, null], "none": {} }`,
	).Replace(string(file))
	if string(got) != want {
		t.Errorf("want\n%s\ngot\n%s", want, got)
	}

	keyless := read()
	keyless.Cases[0].Steps[3].Response = json.RawMessage(`{"error":"not_found"}`)
	if out, err := contractRewrite(file, before, keyless); err == nil || out != nil || !strings.Contains(err.Error(), `no "response" key`) {
		t.Errorf("a changed answer with no key to hold it: want a refusal and no file, got %v\n%s", err, out)
	}
}

// The fake starts from seed.json's settings, so they must be the ones the
// gateway under test runs with.
func TestContract_SeedSettingsAreTheGateways(t *testing.T) {
	st, env := loadContractSeed(t)
	e, _ := newContractEnv(t, st)
	rec := e.contractDo(contractStep{Method: http.MethodGet, Path: "/managed/settings"}, env.Client, e.cookie("admin", false))
	if rec.Code != http.StatusOK {
		t.Fatalf("GET /managed/settings: %d %s", rec.Code, rec.Body.String())
	}
	got := contractNormalize(decodeAny(t, rec.Body.Bytes())).(map[string]any)["settings"]
	if want := decodeAny(t, env.Settings); !reflect.DeepEqual(got, want) {
		t.Fatalf("seed.json settings differ from the gateway's:\nwant %v\ngot  %v", want, got)
	}
}

// contractVectors is the checks the fake repeats before it answers 422, as
// vectors both sides run (validation.json), and the glob vectors the
// entitlement match is held to on both sides (rbac_test.go, and the app's
// src/core/rbac.ts through the fake).
type contractVectors struct {
	Username contractVectorList `json:"username"`
	Broker   contractVectorList `json:"broker"`
	Host     contractVectorList `json:"host"`
	Port     contractVectorList `json:"port"`
	Password contractVectorList `json:"password"`
	// The broker usernames a connection save accepts (checkBrokerUsernames).
	SempUsername   contractVectorList `json:"sempUsername"`
	ClientUsername contractVectorList `json:"clientUsername"`
	Scheme         struct {
		Semp   contractVectorList `json:"semp"`
		Client contractVectorList `json:"client"`
	} `json:"scheme"`
	Modules struct {
		Valid   [][]string `json:"valid"`
		Invalid [][]string `json:"invalid"`
	} `json:"modules"`
	// Glob rows are [pattern, value, expected].
	Glob [][3]any `json:"glob"`
}

type contractVectorList struct {
	Valid   []string `json:"valid"`
	Invalid []string `json:"invalid"`
}

func readContractVectors(t *testing.T) contractVectors {
	t.Helper()
	var v contractVectors
	dec := json.NewDecoder(bytes.NewReader(readContract(t, "validation.json")))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&v); err != nil {
		t.Fatalf("validation.json: %v", err)
	}
	return v
}

func TestContract_Validation(t *testing.T) {
	v := readContractVectors(t)
	type vectors = contractVectorList
	checks := []struct {
		name string
		vec  vectors
		ok   func(string) bool
	}{
		{"username", v.Username, func(s string) bool { return validName(usernamePattern, s) }},
		{"broker", v.Broker, func(s string) bool { return validName(brokerPattern, s) }},
		{"host", v.Host, validHost},
		{"port", v.Port, func(s string) bool { return validatePort(s) == nil }},
		{"password", v.Password, func(s string) bool { return checkPasswordPolicy(s, passwordMinLen) == nil }},
		{"sempUsername", v.SempUsername, validSempUser},
		{"clientUsername", v.ClientUsername, validClientUser},
		{"scheme.semp", v.Scheme.Semp, func(s string) bool { return schemeOK(s, sempTLS, sempPlain) }},
		{"scheme.client", v.Scheme.Client, func(s string) bool { return schemeOK(s, clientTLS, clientPlain) }},
	}
	for _, c := range checks {
		if len(c.vec.Valid) == 0 || len(c.vec.Invalid) == 0 {
			t.Fatalf("%s: both lists need at least one vector", c.name)
		}
		for _, s := range c.vec.Valid {
			if !c.ok(s) {
				t.Errorf("%s %q: want valid", c.name, s)
			}
		}
		for _, s := range c.vec.Invalid {
			if c.ok(s) {
				t.Errorf("%s %q: want invalid", c.name, s)
			}
		}
	}
	if len(v.Modules.Valid) == 0 || len(v.Modules.Invalid) == 0 {
		t.Fatal("modules: both lists need at least one vector")
	}
	for _, ids := range v.Modules.Valid {
		if err := checkModuleIDs("modules", ids); err != nil {
			t.Errorf("modules %q: want valid, got %v", ids, err)
		}
	}
	for _, ids := range v.Modules.Invalid {
		if checkModuleIDs("modules", ids) == nil {
			t.Errorf("modules %q: want invalid", ids)
		}
	}
}

// TestContract_ErrorCodes reads, from the handlers' source, every code the
// gateway can put in a JSON answer's "error" field: a string handed to
// writeError or set as an apiError's Error, directly or through a local the
// same function assigns. testdata/contract/error-codes.json lists them for
// the app: tests/mock-broker/gateway/error-codes.test.ts holds the app's
// messages to that list, so a new code fails here until it is listed (-update
// rewrites the list), then there until the app has a message for it.
func TestContract_ErrorCodes(t *testing.T) {
	got := sentErrorCodes(t)
	if *updateContract {
		out, err := json.MarshalIndent(got, "", "  ")
		if err != nil {
			t.Fatal(err)
		}
		if err := os.WriteFile(filepath.Join(contractDir, "error-codes.json"), append(out, '\n'), 0o644); err != nil {
			t.Fatal(err)
		}
		return
	}
	var want []string
	if err := json.Unmarshal(readContract(t, "error-codes.json"), &want); err != nil {
		t.Fatalf("error-codes.json: %v", err)
	}
	if !slices.Equal(got, want) {
		t.Errorf("the handlers send these error codes; list them in testdata/contract/error-codes.json (go test -run TestContract_ErrorCodes -update), then give the app a message for a new one:\nsent   %q\nlisted %q", got, want)
	}
}

// sentErrorCodes is every error code in the package's non-test source,
// sorted. An Error or writeError argument it cannot read (neither a string,
// the function's own parameter, nor a local it assigns a string) fails the
// test, so a code cannot slip past the list.
func sentErrorCodes(t *testing.T) []string {
	t.Helper()
	names, err := filepath.Glob("*.go")
	if err != nil {
		t.Fatal(err)
	}
	fset := token.NewFileSet()
	seen := map[string]bool{}
	for _, name := range names {
		if strings.HasSuffix(name, "_test.go") {
			continue
		}
		f, err := parser.ParseFile(fset, name, nil, 0)
		if err != nil {
			t.Fatal(err)
		}
		for _, decl := range f.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Body == nil {
				continue
			}
			params := map[string]bool{}
			for _, field := range fn.Type.Params.List {
				for _, n := range field.Names {
					params[n.Name] = true
				}
			}
			assigned := map[string][]string{}
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				if as, ok := n.(*ast.AssignStmt); ok && len(as.Lhs) == len(as.Rhs) {
					for i, lhs := range as.Lhs {
						if id, ok := lhs.(*ast.Ident); ok {
							if s, ok := goString(as.Rhs[i]); ok && s != "" {
								assigned[id.Name] = append(assigned[id.Name], s)
							}
						}
					}
				}
				return true
			})
			sent := func(e ast.Expr) {
				if s, ok := goString(e); ok {
					seen[s] = true
					return
				}
				id, ok := e.(*ast.Ident)
				switch {
				case ok && params[id.Name]:
					// The caller's argument, read at its call.
				case ok && len(assigned[id.Name]) > 0:
					for _, s := range assigned[id.Name] {
						seen[s] = true
					}
				default:
					t.Errorf("%s: an error code this test cannot read; pass a string, or assign one to a local in the same function", fset.Position(e.Pos()))
				}
			}
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				switch n := n.(type) {
				case *ast.CallExpr:
					if id, ok := n.Fun.(*ast.Ident); ok && id.Name == "writeError" && len(n.Args) == 3 {
						sent(n.Args[2])
					}
				case *ast.CompositeLit:
					if id, ok := n.Type.(*ast.Ident); ok && id.Name == "apiError" {
						for _, el := range n.Elts {
							if kv, ok := el.(*ast.KeyValueExpr); ok {
								if k, ok := kv.Key.(*ast.Ident); ok && k.Name == "Error" {
									sent(kv.Value)
								}
							}
						}
					}
				}
				return true
			})
		}
	}
	if len(seen) == 0 {
		t.Fatal("no error code found: the test no longer recognises how the handlers send them")
	}
	return slices.Sorted(maps.Keys(seen))
}

// goString is a string literal's value.
func goString(e ast.Expr) (string, bool) {
	lit, ok := e.(*ast.BasicLit)
	if !ok || lit.Kind != token.STRING {
		return "", false
	}
	s, err := strconv.Unquote(lit.Value)
	return s, err == nil
}
