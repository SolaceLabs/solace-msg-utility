/**
 * Sign-in sessions (go-web-proxy/session.go), without the clock: a session
 * lasts until it is dropped or expired from the control panel.
 *
 * A drop (sign-out, a replaced session, a password change, a changed
 * administrator flag, a deleted user) tells the listeners, which close that
 * session's SMF sockets; an expiry does not, as in the gateway. A user-wide
 * drop also says so on its own (`onDropUser`), so a socket whose session had
 * already expired still closes, as `sessions.onDropUser` does in the gateway.
 *
 * A session notes which connections it has dialled (noteDial): it goes on
 * reaching those through a rename (connid.ts).
 *
 * Mock-only.
 */

export interface Session {
    user: string;
    mustChange: boolean;
    /** The connections seq when the session first dialled each connection, by the connection's id. */
    dialled?: Record<string, number>;
}

function newId(): string {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}

export function createSessions() {
    const byId = new Map<string, Session>();
    const onDrop: ((id: string, s: Session) => void)[] = [];
    const onDropUser: ((user: string) => void)[] = [];

    function drop(id: string): void {
        const s = byId.get(id);
        if (!s) return;
        byId.delete(id);
        onDrop.forEach(fn => fn(id, s));
    }

    return {
        create(user: string, mustChange: boolean): string {
            const id = newId();
            byId.set(id, { user, mustChange });
            return id;
        },
        get(id: string | null): Session | null {
            return (id && byId.get(id)) || null;
        },
        drop,
        /** The session was given a connection's credential at this connections seq; the first dial counts. */
        noteDial(id: string, conn: string, seq: number): void {
            const s = byId.get(id);
            if (s) (s.dialled ??= {})[conn] ??= seq;
        },
        /** The seq noteDial recorded for a connection; 0 for none. */
        dialledAt(id: string, conn: string | undefined): number {
            return byId.get(id)?.dialled?.[conn ?? ''] ?? 0;
        },
        dropUser(user: string): void {
            for (const [id, s] of Array.from(byId)) if (s.user === user) drop(id);
            onDropUser.forEach(fn => fn(user));
        },
        /** Every session of the user but `keep`, which is this browser's: ended as a drop is, with no user-wide notice. */
        dropOthers(user: string, keep: string | null): void {
            for (const [id, s] of Array.from(byId)) if (s.user === user && id !== keep) drop(id);
        },
        /** Every session, ended as a drop is (a restart of the gateway). */
        dropAll(): void {
            for (const id of Array.from(byId.keys())) drop(id);
        },
        /** Gone without telling anyone, as an idle or absolute expiry is. */
        expire(id: string): void {
            byId.delete(id);
        },
        onDrop(fn: (id: string, s: Session) => void): void {
            onDrop.push(fn);
        },
        onDropUser(fn: (user: string) => void): void {
            onDropUser.push(fn);
        },
        dump(): [string, Session][] {
            return Array.from(byId, ([id, s]) => [id, { ...s, ...(s.dialled ? { dialled: { ...s.dialled } } : {}) }]);
        },
        load(entries: [string, Session][]): void {
            byId.clear();
            entries.forEach(([id, s]) => byId.set(id, { ...s }));
        },
    };
}

export type GatewaySessions = ReturnType<typeof createSessions>;
