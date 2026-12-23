package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"os"
	"reflect"
	"slices"
	"strings"
	"testing"
)

// countConnIDs makes s number its connections 1, 2, 3 ... in list order, and
// go on counting, so a test knows their ids.
func countConnIDs(s *store) {
	n := 0
	s.mu.Lock()
	defer s.mu.Unlock()
	s.ids = connIDs{next: func() string { n++; return connNo(n) }}
	s.ids.follow(s.conns, s.connsSeq, "", "", nil)
}

// connNo is the nth id countConnIDs gives out.
func connNo(n int) string { return fmt.Sprintf("%016x", n) }

func TestNewConnID_IsWhatAPathMayHold(t *testing.T) {
	a, b := newConnID(), newConnID()
	if a == b {
		t.Errorf("two ids are the same: %s", a)
	}
	if name, id, ok := parseConnSegment(connSegment("b1", a)); name != "b1" || id != a || !ok {
		t.Errorf("%s reads back as %q, %q, %v", connSegment("b1", a), name, id, ok)
	}
}

func TestParseConnSegment(t *testing.T) {
	id := connNo(7)
	for _, tc := range []struct {
		seg, name, id string
		ok            bool
	}{
		{"b1", "b1", "", true},
		{"b1~" + id, "b1", id, true},
		{"b1~", "", "", false},
		{"b1~" + id[1:], "", "", false},
		{"b1~" + strings.ToUpper(connNo(10)), "", "", false},
		{"b1~" + id + "~" + id, "", "", false},
		{"~" + id, "", "", false},
		{"..~" + id, "", "", false},
		{"b 1~" + id, "", "", false},
		{"", "", "", false},
	} {
		name, got, ok := parseConnSegment(tc.seg)
		if ok != tc.ok || (ok && (name != tc.name || got != tc.id)) {
			t.Errorf("%q: got %q, %q, %v", tc.seg, name, got, ok)
		}
	}
}

// A connection keeps its id while its name stays or is changed by a rename;
// a name that was away for a commit, or is freed by a rename, gets a new one.
func TestConnIDs_FollowTheConnections(t *testing.T) {
	n := 0
	ids := connIDs{next: func() string { n++; return fmt.Sprint(n) }}
	list := func(names ...string) []connRec {
		var out []connRec
		for _, name := range names {
			out = append(out, connRec{Broker: name})
		}
		return out
	}
	step := func(what string, want map[string]string) {
		t.Helper()
		if !reflect.DeepEqual(ids.byName, want) {
			t.Fatalf("%s: got %v, want %v", what, ids.byName, want)
		}
	}
	ids.follow(list("b1", "b2"), 1, "", "", nil)
	step("load", map[string]string{"b1": "1", "b2": "2"})
	ids.follow(list("b1", "b2", "b3"), 2, "b3", "b3", nil)
	step("create", map[string]string{"b1": "1", "b2": "2", "b3": "3"})
	ids.follow(list("b9", "b2", "b3"), 3, "b1", "b9", nil)
	step("rename", map[string]string{"b9": "1", "b2": "2", "b3": "3"})
	ids.follow(list("b9", "b2", "b3", "b1"), 4, "b1", "b1", nil)
	step("a new connection under the freed name", map[string]string{"b9": "1", "b2": "2", "b3": "3", "b1": "4"})
	ids.follow(list("b9", "b1"), 5, "", "", nil)
	ids.follow(list("b9", "b1", "b2"), 6, "", "", nil)
	step("a name that was deleted", map[string]string{"b9": "1", "b1": "4", "b2": "5"})
	ids.follow(list("b7", "b1", "b2"), 7, "b9", "b7", nil)
	if want := (map[string][]formerName{"1": {{name: "b1", until: 3}, {name: "b9", until: 7}}}); !reflect.DeepEqual(ids.former, want) {
		t.Errorf("former names: got %v, want %v", ids.former, want)
	}
	ids.follow(list("b1", "b2"), 8, "", "", nil)
	if len(ids.former) != 0 {
		t.Errorf("a deleted connection's former names stay: %v", ids.former)
	}
}

// ----- the rename in the store ------------------------------------------------------

// renamed is broker b1 of the fixtures as the console sends it, its passwords
// blank, under the name to.
func renamed(to string) connRec {
	return connRec{
		Broker: to, Hostname: "host1",
		Semp:   sempRec{Port: "1943", Username: "mon"},
		Client: clientRec{Port: "1443", MsgVpns: []vpnRec{{Name: "v1", Username: "u1"}, {Name: "v2", Username: "u2"}}},
	}
}

// addAccessUsers adds users whose rows name b1 exactly, by a pattern, and not
// at all.
func addAccessUsers(t *testing.T, s *store) {
	t.Helper()
	row := func(broker string) permRow { return permRow{Brokers: flexStr(broker), MsgVpns: "*", Queues: "*"} }
	putUser(t, s, userRec{Username: "exact", Operate: []permRow{row("b1"), row("b2")}, ReadOnly: []permRow{row("b1")}}, "exact-password-1")
	putUser(t, s, userRec{Username: "pattern", Operate: []permRow{row("b*")}}, "pattern-password-1")
	putUser(t, s, userRec{Username: "other", ReadOnly: []permRow{row("b2")}}, "other-password-1")
}

func rowBrokers(u userRec) []string {
	var out []string
	for _, r := range slices.Concat(u.Operate, u.ReadOnly) {
		out = append(out, string(r.Brokers))
	}
	return out
}

func TestStore_RenameConnectionTakesTheAccessRowsAlong(t *testing.T) {
	f := newStoreFixture(t)
	s := f.load(t)
	addAccessUsers(t, s)
	usersSeq, connsSeq := s.seqs()
	before := map[string]userRec{}
	for _, u := range s.listUsers() {
		before[u.Username] = u
	}
	ren := &connRename{from: "b1", access: true}
	var atCommit []string
	got, err := s.renameConnection(context.Background(), "admin", renamed("b9"), 1, ren, func() { atCommit = ren.users })
	if err != nil {
		t.Fatal(err)
	}
	if want := []string{"viewer", "exact"}; !slices.Equal(ren.users, want) || !slices.Equal(atCommit, want) {
		t.Errorf("users rewritten: %v, at the commit %v, want %v", ren.users, atCommit, want)
	}
	if got != (savedConn{rev: connsSeq + 1, seq: connsSeq + 1}) {
		t.Errorf("saved: %+v", got)
	}
	// What the gateway reads after a restart is what it runs with now.
	for _, s := range []*store{s, f.load(t)} {
		if s.hasConnection("b1") || s.listConnections()[0].Broker != "b9" {
			t.Errorf("the connection keeps its place under the new name: %+v", s.listConnections())
		}
		c := currentConn(t, s, "b9")
		if c.Semp.Password != "semp-b1-pw" || c.Client.MsgVpns[0].Password != "cli-b1v1-pw" || c.Client.MsgVpns[1].Password != "cli-b1v2-pw" {
			t.Error("the stored passwords must move with the connection")
		}
		for name, want := range map[string][]string{"viewer": {"b9"}, "exact": {"b9", "b2", "b9"}, "pattern": {"b*"}, "other": {"b2"}, "admin": {"*"}} {
			u := currentUser(t, s, name)
			if got := rowBrokers(u); !slices.Equal(got, want) {
				t.Errorf("%s: rows name %v, want %v", name, got, want)
			}
			wantRev := before[name].Rev
			if slices.Contains(ren.users, name) {
				wantRev = usersSeq + 1
			}
			if u.Rev != wantRev || u.Password != before[name].Password {
				t.Errorf("%s: rev %d, want %d, and the password hash as it was", name, u.Rev, wantRev)
			}
		}
	}
}

// Without the choice, or when no row names the broker, users.yaml is not
// written at all.
func TestStore_RenameConnectionLeavesUsersAlone(t *testing.T) {
	for _, tc := range []struct {
		name string
		ren  connRename
		conn connRec
		rev  int
	}{
		{"not chosen", connRename{from: "b1"}, renamed("b9"), 1},
		{"no row names it", connRename{from: "b2", access: true}, renamed("b9"), 2},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newStoreFixture(t)
			s := f.load(t)
			usersSeq, _ := s.seqs()
			file := f.readUsers(t)
			if _, err := s.renameConnection(context.Background(), "admin", tc.conn, tc.rev, &tc.ren); err != nil {
				t.Fatal(err)
			}
			if seq, _ := s.seqs(); seq != usersSeq || len(tc.ren.users) != 0 || f.readUsers(t) != file {
				t.Errorf("users.yaml moved from seq %d to %d, users %v", usersSeq, seq, tc.ren.users)
			}
			if got := rowBrokers(currentUser(t, s, "viewer")); !slices.Equal(got, []string{"b1"}) {
				t.Errorf("the viewer's rows: %v", got)
			}
		})
	}
}

// A refused or failed rename changes neither the connection nor the rows.
func TestStore_RenameConnectionRefusals(t *testing.T) {
	for _, tc := range []struct {
		name    string
		prepare func(*testing.T, storeFixture, *store)
		to      string
		rev     int
		is      func(error) bool
	}{
		{"the name is taken", nil, "b2", 1, func(err error) bool { return errors.Is(err, errExists) }},
		{"a stale rev, before the name", nil, "b2", 7, func(err error) bool { var e *staleError; return errors.As(err, &e) && e.rev == 1 }},
		{"users.yaml was changed by hand", func(t *testing.T, f storeFixture, _ *store) {
			data, err := os.ReadFile(f.usersPath)
			if err != nil {
				t.Fatal(err)
			}
			writeFile(t, f.usersPath, string(data)+"\n")
		}, "b9", 1, func(err error) bool { var e *changedOnDiskError; return errors.As(err, &e) && e.file == "users.yaml" }},
		{"the second file cannot be written", func(_ *testing.T, _ storeFixture, s *store) { s.wr.hooks.rename = renameFailing(2) },
			"b9", 1, func(err error) bool { var e *writeFailedError; return errors.As(err, &e) }},
	} {
		t.Run(tc.name, func(t *testing.T) {
			f := newStoreFixture(t)
			s := f.load(t)
			countConnIDs(s)
			if tc.prepare != nil {
				tc.prepare(t, f, s)
			}
			users, conns := s.listUsers(), s.listConnections()
			_, err := s.renameConnection(context.Background(), "admin", renamed(tc.to), tc.rev, &connRename{from: "b1", access: true})
			if !tc.is(err) {
				t.Fatalf("got %v", err)
			}
			if !reflect.DeepEqual(s.listUsers(), users) || !reflect.DeepEqual(s.listConnections(), conns) || s.ids.byName["b1"] != connNo(1) || len(s.ids.former) != 0 {
				t.Error("a refused rename must change nothing in memory")
			}
			var disk connsDoc
			if err := f.sealer(t).readDoc(roleConns, f.connsPath, &disk); err != nil || !reflect.DeepEqual(disk.Connections, conns) {
				t.Errorf("a refused rename must change nothing on disk (%v)", err)
			}
		})
	}
}

// ----- the rename and the sessions ---------------------------------------------------

const relayAbout = "/SEMP/v2/monitor/about"

// renameBody is the PUT body that renames a connection to host:port with the
// VPN v1, keeping its passwords.
func renameBody(host, sempPort, smfPort, to string, access bool) string {
	return fmt.Sprintf(`{"rename":{"to":%q,"updateAccess":%v},"hostname":%q,"semp":{"port":%q,"user":"mon","pass":""},"client":{"port":%q,"msgVpns":[{"name":"v1","user":"u1","pass":""}]}}`,
		to, access, host, sempPort, smfPort)
}

// A session that dialled the connection before the rename goes on relaying
// through it, whatever becomes of its access rows and of the old name. Any
// other session has what the rows give it under the names of now.
func TestRelay_ASessionConnectedBeforeARenameGoesOn(t *testing.T) {
	for _, access := range []bool{true, false} {
		t.Run(fmt.Sprintf("access rows updated %v", access), func(t *testing.T) {
			e, fb := newRelayEnv(t, answerJSON)
			au := e.withAudit(t, auditSettings{access: true})
			b1 := currentConn(t, e.api.store, "b1")
			admin, connected, idle := e.cookie("admin", false), e.cookie("viewer", false), e.cookie("viewer", false)
			byID := "/managed/relay/" + connSegment("b1", connNo(1)) + relayAbout
			expect(t, e.do("GET", byID, "", idle), http.StatusOK, "") // a read is not a connect
			expect(t, e.do("POST", "/managed/dial", dialBody("b1", "v1"), connected), http.StatusOK, "")

			expect(t, e.putConnAs(admin, "b1", renameBody(b1.Hostname, string(b1.Semp.Port), "1443", "b9", access)), http.StatusOK, "")
			expect(t, e.do("GET", byID, "", connected), http.StatusOK, "")
			last := au.entries(t)
			if got := last[len(last)-1]; got.Target != "b9" || got.Msg != "viewer relayed GET /SEMP/v2/monitor/about to b9" {
				t.Errorf("the audit trail names the connection as it is called now: %+v", got)
			}
			others := http.StatusNotFound
			if access {
				others = http.StatusOK
			}
			if rec := e.do("GET", byID, "", idle); rec.Code != others {
				t.Errorf("a session that had not connected: want %d, got %d", others, rec.Code)
			}
			// The old name alone is nobody's now.
			expect(t, e.do("GET", "/managed/relay/b1"+relayAbout, "", connected), http.StatusNotFound, "not_found")

			// A connection made under the old name is another one.
			putConn(t, e.api.store, connRec{Broker: "b1", Hostname: "elsewhere", Semp: sempRec{Port: "1", Username: "mon", Password: "other-pw"},
				Client: clientRec{Port: "1443", MsgVpns: []vpnRec{{Name: "v1", Username: "u1", Password: "p"}}}})
			hits := fb.hits()
			expect(t, e.do("GET", byID, "", connected), http.StatusOK, "")
			if fb.hits() != hits+1 {
				t.Error("the connected session must still reach the renamed broker")
			}

			// The rows still decide: without them the session is out.
			expect(t, e.putUserAs(admin, "viewer", `{"readOnly":[]}`), http.StatusOK, "")
			expect(t, e.do("GET", byID, "", connected), http.StatusNotFound, "not_found")
		})
	}
}

// The socket stays open over a rename, and the SDK reconnects on the path it
// was given. The session can dial again by the connection's id, to switch the
// VPN, while a dial by name goes by the names of now.
func TestSMF_ASessionConnectedBeforeARenameGoesOn(t *testing.T) {
	s := newSMFEnv(t, fakeAnswer{})
	admin, viewer, other := s.cookie("admin", false), s.cookie("viewer", false), s.cookie("viewer", false)
	rec := s.do("POST", "/managed/dial", dialBody("b1", "v1"), viewer)
	expect(t, rec, http.StatusOK, "")
	var dialled dialResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &dialled); err != nil {
		t.Fatal(err)
	}
	ws := s.mustOpen(t, dialled.SMFPath, viewer)
	ws.echo(t, "before")

	expect(t, s.putConnAs(admin, "b1", renameBody(s.brokerHost, "1943", s.brokerPort, "b9", false)), http.StatusOK, "")
	ws.echo(t, "after the rename")
	again := s.mustOpen(t, dialled.SMFPath, viewer)
	again.echo(t, "reconnected")
	if refused := s.open(t, dialled.SMFPath, other); refused.resp.StatusCode != http.StatusNotFound {
		t.Errorf("a session that had not connected: want 404, got %d", refused.resp.StatusCode)
	}
	for _, name := range []string{"b1", "b9"} { // unknown, and not in the viewer's rows
		expect(t, s.do("POST", "/managed/dial", dialBody(name, "v1"), viewer), http.StatusNotFound, "not_found")
	}
	byID := fmt.Sprintf(`{"broker":"b1","vpn":"v1","id":%q}`, connNo(1))
	expect(t, s.do("POST", "/managed/dial", byID, viewer), http.StatusOK, "")
	expect(t, s.do("POST", "/managed/dial", byID, other), http.StatusNotFound, "not_found")

	// The socket's session is gone, but not what its access rested on.
	s.clock.advance(s.cfg.session.absolute)
	admin = s.cookie("admin", false)
	s.api.store.onChange()
	ws.echo(t, "after the session")

	expect(t, s.putUserAs(admin, "viewer", `{"readOnly":[]}`), http.StatusOK, "")
	ws.expectClosed(t)
	again.expectClosed(t)
}

// A session keeps what its user could reach under each name the broker had
// since the session's first dial, as long as the access rows still say so.
func TestStore_FormerNamesCountFromTheFirstDial(t *testing.T) {
	s := newStoreWithFixtures(t)
	countConnIDs(s)
	row := func(broker, vpn string) permRow {
		return permRow{Brokers: flexStr(broker), MsgVpns: flexStr(vpn), Queues: "*"}
	}
	putUser(t, s, userRec{Username: "u", ReadOnly: []permRow{row("b1", "v1"), row("b5", "v2")}}, "user-password-12")
	reach := func(ref connRef) []string {
		t.Helper()
		u := currentUser(t, s, "u")
		_, _, vpns, ok := s.find(&u, ref)
		if !ok {
			t.Fatalf("%+v finds no connection", ref)
		}
		var names []string
		for _, v := range vpns {
			names = append(names, v.Name)
		}
		slices.Sort(names)
		return names
	}
	rename := func(from, to string) {
		t.Helper()
		if _, err := s.renameConnection(context.Background(), "", renamed(to), currentConn(t, s, from).Rev, &connRename{from: from}); err != nil {
			t.Fatal(err)
		}
	}
	first := connRef{id: connNo(1), since: s.connsSeq}
	rename("b1", "b5")
	second := connRef{id: connNo(1), since: s.connsSeq}
	rename("b5", "b9")
	third := connRef{id: connNo(1), since: s.connsSeq}
	for _, tc := range []struct {
		what string
		ref  connRef
		want []string
	}{
		{"never dialled", connRef{id: connNo(1)}, nil},
		{"dialled as b1", first, []string{"v1", "v2"}},
		{"dialled as b5", second, []string{"v2"}},
		{"dialled as b9", third, nil},
	} {
		if got := reach(tc.ref); !slices.Equal(got, tc.want) {
			t.Errorf("%s: reaches %v, want %v", tc.what, got, tc.want)
		}
	}
	// A row under a former name that came later is meant for whatever has that
	// name now, and one that went takes its access with it.
	u := currentUser(t, s, "u")
	u.ReadOnly = []permRow{row("b1", "*")}
	putUser(t, s, u, "")
	if got := reach(first); !slices.Equal(got, []string{"v1"}) {
		t.Errorf("after the rows changed: reaches %v, want v1 alone", got)
	}
	if _, _, _, ok := s.find(&u, connRef{name: "b9", id: connNo(8)}); ok {
		t.Error("an id nothing has must find nothing, whatever the name")
	}
	// Access that ended does not come back with a row written later.
	for _, rows := range [][]permRow{nil, {row("b1", "*")}} {
		u = currentUser(t, s, "u")
		u.ReadOnly = rows
		putUser(t, s, u, "")
		if got := reach(first); len(got) != 0 {
			t.Errorf("rows %v after the access ended: reaches %v, want nothing", rows, got)
		}
	}
}

// With the rows rewritten, the old name gives a connected session nothing of
// its own: once its user is moved to another connection that took the name, the
// renamed one is out of reach. A user who was deleted has nothing left either.
func TestStore_ARewrittenRowLeavesNothingUnderTheFormerName(t *testing.T) {
	s := newStoreWithFixtures(t)
	countConnIDs(s)
	rows := []permRow{{Brokers: "b1", MsgVpns: "v1", Queues: "*"}}
	for _, name := range []string{"moved", "deleted"} {
		putUser(t, s, userRec{Username: name, ReadOnly: rows}, "user-password-12")
	}
	connected := connRef{name: "b1", id: connNo(1), since: s.connsSeq}
	if _, err := s.renameConnection(context.Background(), "", renamed("b9"), currentConn(t, s, "b1").Rev, &connRename{from: "b1", access: true}); err != nil {
		t.Fatal(err)
	}
	if _, ok := s.smfTarget("moved", connected, "v1"); !ok {
		t.Fatal("the rewritten row keeps the connected session's access")
	}
	putConn(t, s, connRec{Broker: "b1", Hostname: "elsewhere", Semp: sempRec{Port: "1", Username: "mon", Password: "p"},
		Client: clientRec{Port: "1443", MsgVpns: []vpnRec{{Name: "v1", Username: "u1", Password: "p"}}}})
	u := currentUser(t, s, "moved")
	u.ReadOnly = rows
	putUser(t, s, u, "")
	if _, err := s.deleteUser(context.Background(), "", "deleted", currentUser(t, s, "deleted").Rev); err != nil {
		t.Fatal(err)
	}
	putUser(t, s, userRec{Username: "deleted", ReadOnly: rows}, "user-password-12")
	for _, name := range []string{"moved", "deleted"} {
		if target, ok := s.smfTarget(name, connected, "v1"); ok {
			t.Errorf("%s still reaches %s", name, target.broker)
		}
	}
}

// A socket opened by the broker's name alone belongs to the connection that had
// the name then, as if its path had given the id: it goes on through a rename
// for a session that dialled, and ends with the access of one that did not.
func TestSMF_ASocketOpenedByNameStaysWithItsConnection(t *testing.T) {
	s := newSMFEnv(t, fakeAnswer{})
	admin, viewer := s.cookie("admin", false), s.cookie("viewer", false)
	ws := s.mustOpen(t, "/managed/smf/b1/v1", viewer)
	ws.echo(t, "before")
	expect(t, s.putConnAs(admin, "b1", renameBody(s.brokerHost, "1943", s.brokerPort, "b9", false)), http.StatusOK, "")
	// This session never dialled, so only the name of now counts for it.
	ws.expectClosed(t)

	putConn(t, s.api.store, connRec{Broker: "b1", Hostname: s.brokerHost, Semp: sempRec{Port: "1943", Username: "mon", Password: "p"},
		Client: clientRec{Port: flexStr(s.brokerPort), MsgVpns: []vpnRec{{Name: "v1", Username: "u1", Password: "p"}}}})
	expect(t, s.do("POST", "/managed/dial", dialBody("b1", "v1"), viewer), http.StatusOK, "")
	byName := s.mustOpen(t, "/managed/smf/b1/v1", viewer)
	expect(t, s.putConnAs(admin, "b1", renameBody(s.brokerHost, "1943", s.brokerPort, "b8", false)), http.StatusOK, "")
	byName.echo(t, "dialled, so it goes on")
}

func TestSessions_DialledAtKeepsTheFirstDial(t *testing.T) {
	ss := newSessions(func() sessionLimits { return testSessionLimits }, newFakeClock().now)
	id := ss.create("viewer", false)
	ss.noteDial(id, "c1", 4)
	ss.noteDial(id, "c1", 9)
	ss.noteDial(id, "c2", 9)
	ss.noteDial("gone", "c1", 4)
	for conn, want := range map[string]int{"c1": 4, "c2": 9, "c3": 0} {
		if got := ss.dialledAt(id, conn); got != want {
			t.Errorf("%s: %d, want %d", conn, got, want)
		}
	}
	if got := ss.dialledAt("gone", "c1"); got != 0 {
		t.Errorf("no session: %d", got)
	}
}

// ----- the rename through the API ----------------------------------------------------

func TestManagedAPI_RenameConnection(t *testing.T) {
	const rest = `"hostname":"host1","semp":{"port":"1943","user":"mon","pass":""},"client":{"port":"1443","msgVpns":[{"name":"v1","user":"u1","pass":""},{"name":"v2","user":"u2","pass":""}]}}`
	e := newManagedEnv(t, nil)
	au := e.withAudit(t, auditSettings{})
	admin, viewer := e.cookie("admin", false), e.cookie("viewer", false)
	put := func(broker, rename string, rev int) {
		t.Helper()
		expect(t, e.do("PUT", "/managed/connections/"+broker, fmt.Sprintf(`{"rev":%d,"rename":%s,`, rev, rename)+rest, admin), http.StatusOK, "")
	}
	put("b1", `{"to":"b9","updateAccess":true}`, 1)
	// The same name is no rename, whatever the choice says, and changes no user.
	put("b9", `{"to":"b9","updateAccess":true}`, 3)
	put("b9", `{"to":"b8","updateAccess":false}`, 3)
	expect(t, e.do("GET", "/managed/me", "", viewer), http.StatusOK, "") // no session ends
	au.expect(t,
		auditEntry{Actor: "admin", Action: "connection.update", Target: "b1", Outcome: "ok", Changed: []string{"name", "access of viewer"},
			Wrote: slices.Concat(connsWrote(3), usersWrote(3)), Msg: "admin updated connection b1 (renamed to b9, access rows updated): name, access of viewer"},
		auditEntry{Actor: "admin", Action: "connection.update", Target: "b9", Outcome: "ok", Wrote: connsWrote(4), Msg: "admin updated connection b9"},
		auditEntry{Actor: "admin", Action: "connection.update", Target: "b9", Outcome: "ok", Changed: []string{"name"}, Wrote: connsWrote(5),
			Msg: "admin updated connection b9 (renamed to b8, access rows left as they were): name"},
	)
	if line := logLine(e.log.String(), `msg="connection renamed"`, "target=b1", "to=b9"); !strings.Contains(line, "access_updated_for=[viewer]") {
		t.Errorf("the log of the rename: %q", line)
	}
	for _, tc := range []struct {
		what, body string
		status     int
		code       string
	}{
		{"a name that is taken", `{"rev":5,"rename":{"to":"b2","updateAccess":true},` + rest, http.StatusConflict, "exists"},
		{"a name that is no name", `{"rev":5,"rename":{"to":"b 2"},` + rest, http.StatusUnprocessableEntity, "invalid"},
		{"no name", `{"rev":5,"rename":{},` + rest, http.StatusUnprocessableEntity, "invalid"},
		{"a new connection", `{"rev":0,"rename":{"to":"b7"},` + rest, http.StatusUnprocessableEntity, "invalid"},
		{"an unknown field", `{"rev":5,"rename":{"to":"b7","x":1},` + rest, http.StatusBadRequest, "bad_request"},
		{"a stale rev", `{"rev":3,"rename":{"to":"b7"},` + rest, http.StatusConflict, "stale"},
	} {
		t.Run(tc.what, func(t *testing.T) {
			expect(t, e.do("PUT", "/managed/connections/b8", tc.body, admin), tc.status, tc.code)
			if !e.api.store.hasConnection("b8") || e.api.store.hasConnection("b7") {
				t.Error("a refused rename must change nothing")
			}
		})
	}
}
