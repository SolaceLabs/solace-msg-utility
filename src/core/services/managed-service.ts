/**
 * Managed session client — the signed-in user's profile and sign-out, over the
 * gateway's session cookie (see `managed-api.ts`).
 *
 * Lives in core (not a module) because both the connections module's Managed
 * panel and the standalone admin app read the session through it.
 */
import type { QGlob } from '../types';
import { managedRequest, type ManagedResult, type TwoFactorState } from './managed-api';

/** A single Message VPN the user may connect to on a broker. */
export interface ManagedVpn {
    name: string;
}

/**
 * A broker the user is entitled to: names only. The gateway keeps the address
 * and every credential; the SEMP relay and dial use them on the user's behalf.
 */
export interface ManagedConnection {
    broker: string;
    /** Which connection it is; it stays when an administrator renames the broker. */
    id: string;
    msgVpns: ManagedVpn[];
}

/** The /managed/me response: the signed-in user's profile + entitled connections. */
export interface ManagedProfile {
    username: string;
    admin: boolean;
    /** The user's raw permission rows (drive client-side queue filtering). */
    operate: QGlob[];
    readOnly: QGlob[];
    brokers: ManagedConnection[];
    /** App modules this user may open; drives module control (`rbac.ts`). */
    modules: string[];
    /** Forwarding is turned off for this user; left out for a user who may forward. */
    noForwarding?: boolean;
    /** The gateway's two-factor mode and whether this user has set it up; absent from a gateway that does not send it. */
    twoFactor?: TwoFactorState;
}

/**
 * The POST /managed/dial answer: the VPN's client username and password, and
 * the gateway path of its SMF socket. The one broker credential the browser
 * ever receives, used for the SDK login at once and never stored.
 */
export interface DialResponse {
    smfPath: string;
    vpn: string;
    user: string;
    pass: string;
    /** How the SDK connects and reconnects: the gateway's `session` settings, times in milliseconds. */
    sdk: { connectRetries: number; connectTimeoutMs: number; reconnectRetries: number; reconnectWaitMs: number };
}

export interface ManagedService {
    /**
     * GET /managed/me. The profile of the session's user, or the gateway's
     * code: `unauthenticated` (no session), `password_change_required`.
     */
    me(): Promise<ManagedResult<ManagedProfile>>;
    /** POST /managed/logout. Ends the gateway session; callers ignore the outcome. */
    logout(): Promise<ManagedResult<void>>;
    /**
     * POST /managed/dial: `not_found` alike for an unknown and a not-entitled
     * VPN. The id decides which broker is meant; the name is what this page
     * read with it, which a rename may have changed since.
     */
    dial(broker: string, id: string, vpn: string): Promise<ManagedResult<DialResponse>>;
    /** The SEMP relay base for a broker: every SEMP path is appended to it. The id decides; the name is for logs. */
    relayBase(broker: string, id: string): string;
}

export function createManagedService(): ManagedService {
    return {
        me: () => managedRequest<ManagedProfile>('GET', '/managed/me'),
        logout: () => managedRequest('POST', '/managed/logout'),
        dial: (broker, id, vpn) => managedRequest<DialResponse>('POST', '/managed/dial', { broker, id, vpn }),
        relayBase: (broker, id) => `/managed/relay/${encodeURIComponent(`${broker}~${id}`)}`,
    };
}
