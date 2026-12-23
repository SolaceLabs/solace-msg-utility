/**
 * Connection-domain types shared across the connections module (primary)
 * and any future module that needs broker connectivity (e.g. queue-copy's
 * secondary destination connection).
 *
 * These describe the persisted/in-memory *data shape* — they say nothing
 * about lifecycle, persistence, or how a particular module bridges connection
 * events to its own state. That's the consumer's job.
 */

/** Solace messaging client config. Ports are persisted as strings (raw form values). */
export interface SolaceConfig {
    protocol: string;
    port: string;
    urlPath: string;
    vpn: string;
    user: string;
    authMode: 'basic' | 'oauth';
    connectRetries: number;
    connectTimeout: number;
    reconnectRetries: number;
    reconnectWait: number;
    maxMessagesPerQueue: number;
    /**
     * User-editable identifier embedded into the SDK `clientName` session
     * property. The connections module autofills with a UUID at install time,
     * persists the user's chosen value via config, and at Connect time
     * composes the full clientName as `SolMsgUtil/YYYYMMDDHHMMSS/{clientNameId}`.
     */
    clientNameId: string;
    /**
     * Managed sessions only: the gateway path of this VPN's SMF socket
     * (`/managed/smf/{broker}~{id}/{vpn}`, from dial). When set, the SDK connects to
     * it on the page's own host, and `protocol`/`port`/`urlPath` are unused.
     */
    smfPath?: string;
    /**
     * The deployment's `/hosted` verdict (`AppState.connConfig.hosted`), set by
     * the caller from that single home: when true the broker URL is routed
     * through the gateway's proxy path (`buildBrokerUrl`). Unset means Direct.
     */
    hosted?: boolean;
}

/** SEMP REST management config. */
export interface SempConfig {
    protocol: string;
    port: string;
    urlPath: string;
    user: string;
    /**
     * Managed sessions only: the gateway's SEMP relay for one broker
     * (`/managed/relay/{broker}~{id}`). When set, every SEMP request goes there
     * with no Authorization header: the gateway adds the broker's stored SEMP
     * account, and the session cookie authenticates the browser.
     */
    relayBase?: string;
    /** As `SolaceConfig.hosted`: route through the gateway's proxy path. */
    hosted?: boolean;
}

/**
 * Full broker connection config. `host` serves SEMP and messaging alike,
 * unless `messagingHost` names another host for messaging: an appliance,
 * whose management and messaging addresses differ (`./broker-hosts.ts`).
 */
export interface ConnectionConfig {
    host: string;
    messagingHost?: string;
    solace: SolaceConfig;
    semp: SempConfig;
}

/**
 * Live credentials. Never persisted (passwords are sensitive); held in memory
 * only for the duration of a connect attempt or session.
 */
export interface ConnectionCredentials {
    solacePass?: string;
    sempPass?: string;
}

/**
 * A scoped SEMP fetch context. Returned by the SEMP factory's onConnected hook
 * after credentials are validated, and consumed by the discovery service and
 * any other module that needs to make SEMP requests against a specific broker.
 *
 * `fetch` accepts an endpoint *path* only (e.g. `/SEMP/v2/monitor/msgVpns?count=100`
 * or `/SEMP` for v1 RPC). The closure captures the connection-form values
 * (protocol, host, port, urlPath) at connect time and assembles the full URL
 * internally on every call — applying hosted-mode gateway routing automatically.
 * Callers never construct or pass broker-direct URLs.
 *
 * `baseUrl` is diagnostic only (used for "trust this URL" links and logging).
 * Do NOT use it to build request URLs — call `fetch(path, …)` instead.
 */
export interface SempContext {
    fetch: (path: string, opts?: RequestInit) => Promise<Response>;
    baseUrl: string;
}
