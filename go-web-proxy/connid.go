package main

import (
	"crypto/rand"
	"encoding/hex"
	"regexp"
	"slices"
	"strings"
)

// A connection is stored, granted and shown by its name, and an administrator
// may change that name while users are connected through it. Their sessions
// must then go on reaching the same connection, and must never reach another
// one that is given the old name later. So each connection also has an id,
// which stays with it when it is renamed.
//
// /managed/me names a broker with its id, and the browser puts both in the
// path of a relay call and of an SMF socket, as name~id. The id decides which
// connection is meant; the name is there for people who read a proxy's log. A
// path with a name alone means the connection that has the name now.
//
// Ids are random and live in memory only. A restart ends every session, so
// nothing that holds an id outlives it.
type connIDs struct {
	next   func() string           // makes an id; a field so tests can count instead
	byName map[string]string       // the id of each connection, by its name now
	former map[string][]formerName // by id: the names a connection had before
}

// formerName is a name a connection had until the commit that moved
// connections.yaml to seq until, and had, by username, the VPNs each user could
// reach under it then and has been able to ever since (prune).
type formerName struct {
	name  string
	until int
	had   map[string][]string
}

const connIDSeparator = "~" // outside brokerPattern, and no URL escape changes it

var connIDPattern = regexp.MustCompile(`^[0-9a-f]{16}$`)

func newConnID() string {
	b := make([]byte, 8)
	rand.Read(b) // never fails: since Go 1.24 it crashes the process instead
	return hex.EncodeToString(b)
}

// follow carries the ids over to conns, the list committed at seq: a
// connection keeps the id its name had, a new name gets a new one, and the
// connection renamed from from to to (the same name for no rename) takes its
// id along and remembers the name it had, with had. An import keeps ids by name
// too.
func (ids *connIDs) follow(conns []connRec, seq int, from, to string, had map[string][]string) {
	byName, former := map[string]string{}, map[string][]formerName{}
	for _, c := range conns {
		was := c.Broker
		if from != to && was == to {
			was = from
		}
		id := ids.byName[was]
		if id == "" {
			id = ids.next()
		}
		byName[c.Broker] = id
		if names := ids.former[id]; len(names) > 0 {
			former[id] = names
		}
	}
	if from != to {
		id := byName[to]
		former[id] = append(slices.Clone(former[id]), formerName{name: from, until: seq, had: had})
	}
	ids.byName, ids.former = byName, former
}

// connRef is how a request or an open socket means a connection: by id, or
// with no id by the name it has now. since is the seq of connections.yaml when
// the session first dialled the connection, 0 when it has not
// (sessions.dialledAt).
type connRef struct {
	name, id string
	since    int
}

// prune takes out of every former name what the access rows do not give under
// it. It runs at each publish, so access that has ended once does not come back
// with a row written later: the name may be another connection's by then, and
// the row meant for that one. Called with s.mu held for writing.
func (s *store) prune() {
	for _, names := range s.ids.former {
		for _, f := range names {
			for username, vpns := range f.had {
				u, _ := s.findUser(username) // a deleted user has no rows
				f.had[username] = slices.DeleteFunc(vpns, func(vpn string) bool { return !entitled(&u, f.name, vpn) })
			}
		}
	}
}

// find is the connection ref means, its id, and the VPNs of it that u may reach
// in the session ref comes from: those the access rows give under the name it
// has now, and, for a session that dialled it before a rename, those the user
// has kept under the former name (formerName.had). Called with s.mu held.
func (s *store) find(u *userRec, ref connRef) (connRec, string, []vpnRec, bool) {
	for _, c := range s.conns {
		id := s.ids.byName[c.Broker]
		if ref.id != "" && ref.id != id || ref.id == "" && ref.name != c.Broker {
			continue
		}
		vpns := entitledVPNs(u, c)
		for _, v := range c.Client.MsgVpns {
			kept := slices.ContainsFunc(s.ids.former[id], func(f formerName) bool {
				return ref.since > 0 && ref.since < f.until && slices.Contains(f.had[u.Username], v.Name)
			})
			if kept && !slices.Contains(vpns, v) {
				vpns = append(vpns, v)
			}
		}
		return c, id, vpns, true
	}
	return connRec{}, "", nil, false
}

// reachedAs is, by username, the VPNs of the connection broker each user can
// reach under that name: what a rename notes as formerName.had. Called with
// s.mu held.
func (s *store) reachedAs(broker string) map[string][]string {
	had := map[string][]string{}
	c, _ := connectionNamed(s.conns, broker)
	for _, u := range s.users {
		for _, v := range entitledVPNs(&u, c) {
			had[u.Username] = append(had[u.Username], v.Name)
		}
	}
	return had
}

// connID is the id of the connection that has the name now, "" for none.
func (s *store) connID(name string) string {
	s.mu.RLock()
	defer s.mu.RUnlock()
	return s.ids.byName[name]
}

// connSegment is the path segment that means the connection id, called name.
func connSegment(name, id string) string { return name + connIDSeparator + id }

// parseConnSegment reads a decoded path segment: name~id, or a name alone
// (id "").
func parseConnSegment(seg string) (name, id string, ok bool) {
	name, id, hasID := strings.Cut(seg, connIDSeparator)
	return name, id, validName(brokerPattern, name) && (!hasID || connIDPattern.MatchString(id))
}
