package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"strconv"
	"sync"
	"sync/atomic"
	"time"
)

// The audit trail: an always-on record of who did what to the gateway in
// Provisioned mode, kept apart from the application log (OWASP Logging Cheat
// Sheet, NIST SP 800-92, ISO 27001 A.8.15). It is never filtered by LOG_LEVEL
// and never read back to rebuild state. One JSON object per line is appended
// to defaultAuditFile (0600) and the file is rotated by size here, because the
// image has no logrotate and runs non-root on a read-only root filesystem.
//
// An entry names parts, never values: no password, hash, key, passphrase,
// cookie or token, no VPN client or SEMP credential, no settings value (the
// settings keys only) and no backup content. Handlers build an entry with
// auditFor, fill what the action adds and hand it to auditor.record.

// auditCategory groups the actions. admin and auth are always recorded;
// access only while audit.access is true.
type auditCategory string

const (
	auditAdmin  auditCategory = "admin"
	auditAuth   auditCategory = "auth"
	auditAccess auditCategory = "access"
)

// Outcomes of an audited action.
const (
	auditOK      = "ok"
	auditRefused = "refused"
)

// The audited actions, by category.
const (
	// admin
	auditUserCreate       = "user.create"
	auditUserUpdate       = "user.update"
	auditUserDelete       = "user.delete"
	auditConnectionCreate = "connection.create"
	auditConnectionUpdate = "connection.update"
	auditConnectionDelete = "connection.delete"
	auditSettingsUpdate   = "settings.update"
	auditBackupExport     = "backup.export"
	auditBackupImport     = "backup.import"
	auditScheduleSet      = "schedule.set"
	auditScheduleRemove   = "schedule.remove"
	auditTwoFactorReset   = "user.twofactor.reset"

	// admin: the gateway's TLS files and its restart (tls_api.go, restart.go)
	auditTLSCertificateReplace = "tls.certificate.replace"
	auditTLSTrustAdd           = "tls.trust.add"
	auditTLSTrustRemove        = "tls.trust.remove"
	auditRestart               = "gateway.restart"

	// auth
	auditSignin         = "signin"
	auditSignout        = "signout"
	auditPasswordChange = "password.change"
	auditLockout        = "lockout"
	auditTwoFactorEnrol = "twofactor.enrol"
	// access
	auditDial     = "dial"
	auditSMFOpen  = "smf.open"
	auditSMFClose = "smf.close"
	auditRelay    = "relay"
	// A Message VPN lookup for the connection form (vpns.go).
	auditVPNLookup = "vpns.lookup"
)

// auditBadCode is the Code of a refused signin or twofactor.enrol whose one-time
// code was wrong. The entry never holds the code typed.
const auditBadCode = "bad_code"

// signedInMsg is the msg of an ok signin: the session opened after the password
// (and the code, when one was asked).
func signedInMsg(user string) string { return user + " signed in" }

// signedInRecoveryMsg is the msg of an ok signin made with a recovery code, and
// how many that user has left.
func signedInRecoveryMsg(user string, left int) string {
	return fmt.Sprintf("%s signed in with a recovery code (%d left)", user, left)
}

// twoFactorEnrolMsg is the msg of an ok twofactor.enrol: the first set-up of a
// user's two-factor, or a later one that replaced it.
func twoFactorEnrolMsg(user string, again bool) string {
	if again {
		return user + " set up two-factor sign-in again"
	}
	return user + " set up two-factor sign-in"
}

// auditEntry is one line of the audit log; the field order is the order of the
// JSON keys. record sets Time (RFC 3339, UTC). Actor is the username, "" for an
// unauthenticated attempt; Client the address withClient resolved; Target the
// user, connection or broker acted on; Code the code the API answered on a
// refusal or error; Changed the names of the parts changed, never values;
// Wrote the store files a committed change wrote (auditWrote).
type auditEntry struct {
	Time    string       `json:"time"`
	Actor   string       `json:"actor"`
	Client  string       `json:"client"`
	Action  string       `json:"action"`
	Target  string       `json:"target,omitempty"`
	Outcome string       `json:"outcome"`
	Code    string       `json:"code,omitempty"`
	Changed []string     `json:"changed,omitempty"`
	Wrote   []auditWrote `json:"wrote,omitempty"`
	Msg     string       `json:"msg"`
}

// auditWrote names a store file a committed change wrote: the base name and,
// for the sealed stores and the schedule, the seq the commit gave the file.
// config.yaml has no seq (its rev is a checksum), so it is left out. Only an
// ok entry that wrote a file carries the list.
type auditWrote struct {
	File string `json:"file"`
	Seq  int64  `json:"seq,omitempty"`
}

// audit.onFailure values: what the gateway does once an audit record could
// not be written. continue (the default) logs the lost record loudly and goes
// on; refuse also refuses every change (503 audit_unavailable) until a record
// can be written again. Reads, sign-outs, a restart and a sign-in that writes
// nothing are never refused; the sign-in steps that write (a recovery code, a
// forced password change or two-factor set-up) are.
const (
	auditOnFailureContinue = "continue"
	auditOnFailureRefuse   = "refuse"
)

// auditSettings are the live audit.* keys. onFailure is auditOnFailureContinue
// or auditOnFailureRefuse; the zero value counts as continue.
type auditSettings struct {
	stdout, access bool
	onFailure      string
}

// checkAuditOnFailure validates an audit.onFailure value as the file holds
// it; the empty value (a file or backup from before the key) is the default.
func checkAuditOnFailure(v string) (string, error) {
	switch v {
	case "", auditOnFailureContinue:
		return auditOnFailureContinue, nil
	case auditOnFailureRefuse:
		return v, nil
	}
	return "", fmt.Errorf("key %q has invalid value %q: must be %q or %q", "audit.onFailure", v, auditOnFailureContinue, auditOnFailureRefuse)
}

// Rotation: a write that would take the file past auditMaxBytes renames it to
// .1, shifting .1 to .2 and so on up to .auditKeepFiles; the oldest beyond
// that is deleted, so the trail is at most about 500 MB.
const (
	auditMaxBytes  = 10 << 20
	auditKeepFiles = 50
)

// auditor writes the audit trail. A nil *auditor records nothing, so handlers
// never check for it: Gateway mode has none, and neither do tests that do not
// look at the trail.
type auditor struct {
	lv     *live // audit.stdout and audit.access, read per entry
	stdout io.Writer
	logger *slog.Logger
	now    func() time.Time
	path   string
	// maxSize and keep are fields so tests can rotate after a few lines.
	maxSize int64
	keep    int

	mu   sync.Mutex // one whole line at a time, and the rotation
	f    *os.File   // nil between a failed rotation and the next open
	size int64      // bytes in f
	// failing is true while the last write lost its record. Any write that
	// succeeds clears it. gate reads it for audit.onFailure refuse.
	failing atomic.Bool

	// The stdout copy is written by one goroutine (drainStdout) from outQ, in
	// the order of the records, so a slow or stuck reader of stdout never
	// holds up the file, the writer's slot or another request, nor splits a
	// line. A line that finds the queue full is dropped from the copy and
	// counted in dropped; the next successful copy logs the count once.
	// outMu guards outClosed and the sends on outQ against close; outDone
	// is closed when the drainer has ended. stdoutFailing is true from a
	// failed copy until one succeeds, so the failure is logged once.
	outQ          chan stdoutItem
	outDone       chan struct{}
	outMu         sync.RWMutex
	outClosed     bool
	dropped       atomic.Int64
	stdoutFailing atomic.Bool
	// closeWait is how long close waits for the queued copies to be written.
	closeWait time.Duration
}

// auditStdoutQueue is how many stdout copies wait for the drainer. A record is
// a few hundred bytes and a busy gateway writes a few lines a second, so a
// reader that stalls for several minutes is needed to fill it.
const auditStdoutQueue = 1024

// auditCloseWait bounds how long shutdown waits for a stdout that does not
// take its queued lines.
const auditCloseWait = 5 * time.Second

// stdoutItem is one entry of the stdout queue: a line to write, or a flush
// marker whose done channel is closed once everything before it was written.
type stdoutItem struct {
	line []byte
	done chan struct{}
}

// openAuditor opens (creating, 0600) the audit log at path. A failure is
// systemic, so the caller stops the start. stdout receives the copy of each
// line while audit.stdout is true.
func openAuditor(path string, lv *live, stdout io.Writer, logger *slog.Logger) (*auditor, error) {
	a := &auditor{
		lv: lv, stdout: stdout, logger: logger, now: time.Now,
		path: path, maxSize: auditMaxBytes, keep: auditKeepFiles,
		outQ: make(chan stdoutItem, auditStdoutQueue), outDone: make(chan struct{}), closeWait: auditCloseWait,
	}
	if err := a.open(); err != nil {
		return nil, fmt.Errorf("cannot open the audit log %q: %w. Provisioned mode always writes it. Fix: make the directory writable by the gateway user (UID 65532), e.g. mount a writable volume at /data", path, err)
	}
	go a.drainStdout()
	return a, nil
}

// open appends to the log, creating it. a.mu must be held (or the auditor not
// yet shared).
func (a *auditor) open() error {
	f, err := os.OpenFile(a.path, os.O_APPEND|os.O_CREATE|os.O_WRONLY, 0o600)
	if err != nil {
		return err
	}
	_ = f.Chmod(0o600) // tightens a file an operator created; one we do not own keeps its mode
	a.f, a.size = f, 0
	if info, err := f.Stat(); err == nil {
		a.size = info.Size()
	}
	return nil
}

// auditFor starts an entry for the request's action: the actor is the
// signed-in user (empty before a gate has looked the session up, so a handler
// that knows another name, such as the account a sign-in tried, sets Actor),
// the client the address withClient resolved ("unknown" when it could not).
func auditFor(r *http.Request, action string) auditEntry {
	return auditEntry{Actor: requestUser(r), Client: clientString(r), Action: action}
}

// record appends e. It sets the time, drops an access entry while audit.access
// is off and queues the line for the stdout copy while audit.stdout is on,
// after the file write and outside its lock (copyToStdout). A record that
// could not be written is logged at ERROR as "AUDIT RECORD LOST" with every
// field of the entry (an entry never holds a secret), so the loss is in the
// application log and the stdout copy; it never fails the caller's request.
// What happens to later changes is audit.onFailure's (gate).
func (a *auditor) record(cat auditCategory, e auditEntry) {
	if a == nil {
		return
	}
	set := a.lv.get().audit
	if cat == auditAccess && !set.access {
		return
	}
	e.Time = a.now().UTC().Format(time.RFC3339)
	line, _ := json.Marshal(e) // strings only: it always marshals, and newlines come out escaped
	line = append(line, '\n')
	a.mu.Lock()
	rotateErr, writeErr := a.write(line)
	a.failing.Store(writeErr != nil)
	a.mu.Unlock()
	if rotateErr != nil {
		a.logger.Error("audit log rotation failed; the entry was written to the current file, which keeps growing until the cause is fixed", "path", a.path, "err", rotateErr)
	}
	if writeErr != nil {
		a.logger.Error("AUDIT RECORD LOST", "path", a.path, "err", writeErr,
			"entry_time", e.Time, "actor", e.Actor, "client", e.Client, "action", e.Action, "target", e.Target,
			"outcome", e.Outcome, "code", e.Code, "changed", e.Changed, "wrote", e.Wrote, "entry_msg", e.Msg)
	}
	if set.stdout {
		a.copyToStdout(line)
	}
}

// copyToStdout queues the stdout copy of a line and returns at once: record
// runs under the writer's slot, so a stdout that stalls must not hold it. The
// file already holds the line, so a copy dropped because the queue is full
// loses nothing; it is counted and reported by the next copy that succeeds.
func (a *auditor) copyToStdout(line []byte) {
	a.outMu.RLock()
	defer a.outMu.RUnlock()
	if a.outClosed {
		return
	}
	select {
	case a.outQ <- stdoutItem{line: line}:
	default:
		a.dropped.Add(1)
	}
}

// drainStdout writes the queued copies in order until the queue is closed.
func (a *auditor) drainStdout() {
	defer close(a.outDone)
	for it := range a.outQ {
		if it.done != nil {
			close(it.done)
			continue
		}
		a.writeStdout(it.line)
	}
}

// writeStdout writes one copy. A failed copy is logged once, until a copy
// succeeds again; the first success after drops logs how many lines the copy
// missed.
func (a *auditor) writeStdout(line []byte) {
	_, err := a.stdout.Write(line)
	if err == nil {
		a.stdoutFailing.Store(false)
		if n := a.dropped.Swap(0); n > 0 {
			a.logger.Warn("audit stdout copy dropped lines because stdout could not keep up; the audit log file still holds every entry", "dropped", n)
		}
		return
	}
	if !a.stdoutFailing.Swap(true) {
		a.logger.Error("audit stdout copy failed; the audit log file still holds every entry", "err", err)
	}
}

// flush returns once every stdout copy queued before it has been written (or
// failed). A full queue behind a stdout that takes no lines is given closeWait
// to make room, so flush never holds outMu, and with it close, for longer.
// Nil-safe.
func (a *auditor) flush() {
	if a == nil {
		return
	}
	done := make(chan struct{})
	a.outMu.RLock()
	if a.outClosed {
		a.outMu.RUnlock()
		return
	}
	select {
	case a.outQ <- stdoutItem{done: done}:
	case <-time.After(a.closeWait):
		a.outMu.RUnlock()
		return
	}
	a.outMu.RUnlock()
	<-done
}

// gate is the writer's gate (writer.gate) for audit.onFailure: while the value
// is refuse and the last audit write lost its record, it returns
// errAuditUnavailable and the writer refuses the change with 503. The refusal
// is itself audited by the handler that got it (outcome refused, code
// audit_unavailable); that write succeeding clears the failing state, so the
// next change goes through once the log is writable again. Sign-ins and reads
// never call it. Nil-safe: Gateway mode has no auditor.
func (a *auditor) gate() error {
	if a == nil || a.lv.get().audit.onFailure != auditOnFailureRefuse || !a.failing.Load() {
		return nil
	}
	return errAuditUnavailable
}

// write appends line, rotating first when it would take the file past
// maxSize. It returns the rotation's error and the write's own, separately: a
// rotation that fails still lets the line go to the file as it is (rotateErr
// set, writeErr nil), and only writeErr means the record was lost. a.mu must
// be held.
func (a *auditor) write(line []byte) (rotateErr, writeErr error) {
	if a.size > 0 && a.size+int64(len(line)) > a.maxSize {
		rotateErr = a.rotate()
	}
	if a.f == nil {
		if err := a.open(); err != nil {
			return rotateErr, err
		}
	}
	n, err := a.f.Write(line)
	a.size += int64(n)
	return rotateErr, err
}

// slot is the name of the i-th file: the log itself for 0, else the log with
// the suffix .i.
func (a *auditor) slot(i int) string {
	if i == 0 {
		return a.path
	}
	return a.path + "." + strconv.Itoa(i)
}

// rotate closes the log and moves every file up one place, the oldest falling
// off the end; the caller reopens it. A missing numbered file is skipped.
func (a *auditor) rotate() error {
	_ = a.f.Close() // a failed close of an append-only file loses nothing already written
	a.f = nil
	for i := a.keep; i >= 1; i-- {
		from, to := a.slot(i-1), a.slot(i)
		var err error
		if i == a.keep {
			err = os.Remove(to)
		}
		if err == nil || errors.Is(err, fs.ErrNotExist) {
			err = os.Rename(from, to)
		}
		if err != nil && !(i > 1 && errors.Is(err, fs.ErrNotExist)) {
			return fmt.Errorf("rotate %s to %s: %w", from, to, err)
		}
	}
	return nil
}

// close writes what the stdout queue still holds, then releases the file, at
// shutdown, after the last request. A stdout that takes no lines is given
// closeWait and then left. Nil-safe; a second call finds nothing to do.
func (a *auditor) close() error {
	if a == nil {
		return nil
	}
	a.outMu.Lock()
	if !a.outClosed {
		a.outClosed = true
		close(a.outQ)
	}
	a.outMu.Unlock()
	select {
	case <-a.outDone:
	case <-time.After(a.closeWait):
		a.logger.Warn("audit stdout copy did not finish at shutdown; the audit log file holds every entry", "wait", a.closeWait)
	}
	a.mu.Lock()
	defer a.mu.Unlock()
	if a.f == nil {
		return nil
	}
	err := a.f.Close()
	a.f = nil
	return err
}
