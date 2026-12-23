/**
 * Connection ids (go-web-proxy/connid.go). A connection is stored, granted and
 * shown by its name, which an administrator may change while users are
 * connected through it, so each one also has an id that stays with it. The
 * browser puts both in the path of a relay call and of an SMF socket, as
 * `name~id`: the id decides which connection is meant, and a name alone means
 * the connection that has the name now.
 *
 * The gateway's ids are random; the fake's count, from 0000000000000001 in
 * list order, which the contract cases rely on. A connection keeps its id
 * through a rename and an import (by name); a deleted name that is created
 * again gets a new one. A restart need not renew them: it ends every session,
 * so nothing that holds an id outlives it. A page reload does not end a
 * session, so the store's dump carries them.
 *
 * The demo broker holds its queues by broker name. Each id therefore keeps
 * `data`, the name its connection was created under, which is the demo broker
 * it reaches: a renamed connection shows the same queues, and a connection
 * created under the old name shows that broker's queues too, as a second
 * connection to one broker does.
 *
 * Mock-only.
 */
import { validBroker } from './validate';

/**
 * A name a connection had until the commit that moved the connections to seq
 * `until`, and had, by username, the VPNs each user could reach under it then
 * and has been able to ever since (prune).
 */
export interface FormerName { name: string; until: number; had: Record<string, string[]> }

/** A rename to carry over: the names, and what each user reached under the old one. */
export interface Renamed { from: string; to: string; had: Record<string, string[]> }

export interface ConnIdent { id: string; data: string; former: FormerName[] }

/**
 * How a request or an open socket means a connection: by id, or with none by
 * the name it has now. `since` is the connections seq at which the session
 * first dialled it, 0 or absent when it has not (sessions.dialledAt).
 */
export interface ConnRef { name: string; id?: string; since?: number }

export interface ConnIdsDump { count: number; byName: [string, ConnIdent][] }

const SEPARATOR = '~';
const ID = /^[0-9a-f]{16}$/;

/** A decoded path segment, `name~id` or a name alone; null when it is neither. */
export function parseConnSegment(segment: string): { name: string; id?: string } | null {
    const at = segment.indexOf(SEPARATOR);
    const name = at < 0 ? segment : segment.slice(0, at);
    if (!validBroker(name)) return null;
    if (at < 0) return { name };
    const id = segment.slice(at + 1);
    return ID.test(id) ? { name, id } : null;
}

/** The path segment that means the connection `id`, called `name`. */
export const connSegment = (name: string, id: string): string => `${name}${SEPARATOR}${id}`;

const copy = (i: ConnIdent): ConnIdent => ({ id: i.id, data: i.data, former: i.former.map(f => ({ ...f, had: { ...f.had } })) });

export function createConnIds() {
    let count = 0;
    let byName = new Map<string, ConnIdent>();

    return {
        /**
         * Carry the ids over to `names`, the list committed at `seq`: a name keeps
         * its id, a new one gets the next, and a renamed connection takes its id
         * along and remembers the name it had.
         */
        follow(names: string[], seq: number, rename?: Renamed): void {
            const next = new Map<string, ConnIdent>();
            for (const name of names) {
                const moved = rename?.to === name ? rename : null;
                const ident = byName.get(moved?.from ?? name)
                    ?? { id: (++count).toString(16).padStart(16, '0'), data: name, former: [] };
                next.set(name, moved ? { ...ident, former: [...ident.former, { name: moved.from, until: seq, had: moved.had }] } : ident);
            }
            byName = next;
        },
        /**
         * Take out of every former name what `gives` denies under it now. It runs
         * at each change of the lists, so access that has ended once does not come
         * back with a row written later for another connection of that name.
         */
        prune(gives: (username: string, broker: string, vpn: string) => boolean): void {
            for (const { former } of byName.values()) {
                for (const f of former) {
                    f.had = Object.fromEntries(Object.entries(f.had).map(([user, vpns]) => [user, vpns.filter(v => gives(user, f.name, v))]));
                }
            }
        },
        /** The ident of a connection in the list. */
        of: (name: string): ConnIdent => byName.get(name)!,
        dump(): ConnIdsDump {
            return { count, byName: Array.from(byName, ([name, i]): [string, ConnIdent] => [name, copy(i)]) };
        },
        load(d: ConnIdsDump): void {
            count = d.count;
            byName = new Map(d.byName.map(([name, i]): [string, ConnIdent] => [name, copy(i)]));
        },
    };
}
