package main

import (
	"log/slog"
	"net/http"
	"net/url"
	"sync"
	"time"
)

// POST /managed/dial {broker, id, vpn} is the one place a broker credential
// reaches the browser: an entitled user gets the VPN's client username and
// password, and the gateway path to open the SMF socket on (smf.go). The
// browser keeps the password only for the SDK login it makes at once; a
// reconnect dials again. Stateless: no ticket, so the SDK's own reconnects
// keep working. Read-only users dial too: SMF is how they browse.
//
// The id is the one the browser read with the broker's name (/managed/me), and
// it decides which connection is meant, as in a relay path (connid.go). A
// session that was connected when the broker was renamed can therefore dial it
// again, to switch the VPN say, with the name it knows. A dial that gives no
// id goes by the broker's name as it is now.
const (
	defaultConnectsPerMinute = 20          // dials plus SMF upgrades per user, unless session.connectsPerMinute says otherwise
	connectWindow            = time.Minute // ... in each window
)

type dialRequest struct {
	Broker string `json:"broker"`
	ID     string `json:"id"`
	Vpn    string `json:"vpn"`
}

type dialResponse struct {
	SMFPath string  `json:"smfPath"`
	Vpn     string  `json:"vpn"`
	User    string  `json:"user"`
	Pass    secret  `json:"pass"`
	SDK     sdkJSON `json:"sdk"`
}

// sdkJSON is how the browser's messaging API connects and reconnects: the four
// session settings as the API takes them, times in milliseconds. Read at each
// dial, so a changed setting applies from the next connect.
type sdkJSON struct {
	ConnectRetries   int   `json:"connectRetries"`
	ConnectTimeoutMs int64 `json:"connectTimeoutMs"`
	ReconnectRetries int   `json:"reconnectRetries"`
	ReconnectWaitMs  int64 `json:"reconnectWaitMs"`
}

func (c sdkConnect) json() sdkJSON {
	return sdkJSON{
		ConnectRetries: c.connectRetries, ConnectTimeoutMs: c.timeout.Milliseconds(),
		ReconnectRetries: c.reconnectRetries, ReconnectWaitMs: c.wait.Milliseconds(),
	}
}

// secret is a credential on its way to the browser. It marshals to JSON as
// itself, but prints and logs masked, so neither a log line nor a %v of a
// struct that holds one can carry it.
type secret string

const maskedSecret = "[masked]"

func (secret) String() string { return maskedSecret }

func (secret) GoString() string { return `"` + maskedSecret + `"` }

func (secret) LogValue() slog.Value { return slog.StringValue(maskedSecret) }

type dialer struct {
	store    *store
	sessions *sessions
	rate     *rateWindow
	limits   func() sessionLimits // the live session settings
	logger   *slog.Logger
	audit    *auditor // the audit trail (audit.go); nil records nothing
}

func newDialer(st *store, ss *sessions, rate *rateWindow, limits func() sessionLimits, logger *slog.Logger) *dialer {
	return &dialer{store: st, sessions: ss, rate: rate, limits: limits, logger: logger}
}

// ServeHTTP runs behind managedHandler's gates (session, cross-site writes,
// forced password change). An unknown broker or VPN and one the user is not
// entitled to get the same 404.
func (d *dialer) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	as := sessionOf(r)
	user := as.user
	var body dialRequest
	if !decodeJSON(w, r, &body) {
		return
	}
	target, ok := d.store.smfTarget(user, connRef{name: body.Broker, id: body.ID, since: d.sessions.dialledAt(as.id, body.ID)}, body.Vpn)
	if !ok {
		d.logger.Warn("dial denied", "user", user, "broker", body.Broker, "vpn", body.Vpn)
		writeError(w, http.StatusNotFound, "not_found")
		return
	}
	body.Broker = target.broker // its name now, for the log and the audit trail
	if allowed, wait := d.rate.allow(user); !allowed {
		d.logger.Warn("dial rate limited", "user", user, "broker", body.Broker, "vpn", body.Vpn)
		writeRateLimited(w, wait)
		return
	}
	d.sessions.noteDial(as.id, target.id, target.seq)
	d.logger.Info("dial issued", "user", user, "broker", body.Broker, "vpn", body.Vpn)
	e := auditFor(r, auditDial)
	e.Target, e.Outcome = body.Broker+"/"+body.Vpn, auditOK
	e.Msg = user + " dialed " + e.Target
	d.audit.record(auditAccess, e)
	writeJSON(w, http.StatusOK, dialResponse{
		SMFPath: smfPathFor(body.Broker, target.id, body.Vpn),
		Vpn:     body.Vpn,
		User:    target.user,
		Pass:    secret(target.pass),
		SDK:     d.limits().sdkConnect().json(),
	})
}

// smfPathFor is the gateway path of a VPN's SMF socket; parseSMFPath reads it.
func smfPathFor(broker, id, vpn string) string {
	return smfPrefix + url.PathEscape(connSegment(broker, id)) + "/" + url.PathEscape(vpn)
}

// rateWindow allows limit() events per user in each fixed window. Dial and
// the SMF upgrade share one, so a reconnect loop cannot open sockets faster
// than it could fetch passwords. Keyed by signed-in usernames, so it stays as
// small as the users file. The limit is read at each event, so a changed
// session.connectsPerMinute applies at once.
type rateWindow struct {
	mu     sync.Mutex
	limit  func() int
	window time.Duration
	now    func() time.Time
	byUser map[string]windowCount
}

type windowCount struct {
	start time.Time
	n     int
}

func newRateWindow(limit func() int, window time.Duration, now func() time.Time) *rateWindow {
	return &rateWindow{limit: limit, window: window, now: now, byUser: map[string]windowCount{}}
}

// allow counts one event for user, or reports how long until the window
// resets.
func (rw *rateWindow) allow(user string) (bool, time.Duration) {
	rw.mu.Lock()
	defer rw.mu.Unlock()
	now := rw.now()
	c := rw.byUser[user]
	if now.Sub(c.start) >= rw.window {
		c = windowCount{start: now}
	}
	if c.n >= rw.limit() {
		return false, c.start.Add(rw.window).Sub(now)
	}
	c.n++
	rw.byUser[user] = c
	return true, 0
}
