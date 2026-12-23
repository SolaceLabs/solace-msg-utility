/**
 * The read-only SEMP relay (go-web-proxy/relay.go), answered by the demo
 * broker instead of a real one. Same refusals in the same order: the path,
 * the query, the read-only rule, then the broker; a broker that refuses the
 * stored credential is a `502 upstream_auth`, never a `401` (which would sign
 * the user out). When a test scripts the broker (`upstream`, the gateway
 * contract does), the broker's answer is mapped as relay.go's `forward` maps
 * it: the allowed headers only, a redirect or interim answer a `502`.
 *
 * Not simulated: the cross-site read check, the in-flight cap and the body cap.
 *
 * Mock-only.
 */
import { delay, FAULT, scenario } from '../fixtures';
import { handleSempV1 } from '../server/semp-v1';
import { handleSempV2 } from '../server/semp-v2';
import { parseConnSegment } from './connid';
import { hasControl } from './validate';
import type { ConnTarget } from './store';
import type { GatewayRequest, GatewayResponse } from './types';

export const RELAY_PREFIX = '/managed/relay/';

export interface RelayPath {
    broker: string;
    /** The connection's id (connid.ts); absent when the path names it alone. */
    id?: string;
    /** The escaped tail from `/SEMP` on, as it goes to the broker. */
    rawTail: string;
    v1: boolean;
}

/** safeSegment: not empty, no control character, no `\ % ;`, no empty, `.` or `..` part. */
function safeSegment(d: string): boolean {
    if (d === '' || hasControl(d) || /[\\%;]/.test(d)) return false;
    return d.split('/').every(p => p !== '' && p !== '.' && p !== '..');
}

/** A `%` not followed by two hex digits: the only escape url.PathUnescape and url.ParseQuery refuse. */
const BAD_ESCAPE = /%(?![0-9A-Fa-f]{2})/;

/**
 * url.PathUnescape. Go keeps bytes that are not UTF-8; here each such byte
 * becomes U+FFFD, which every check after it treats as Go treats the byte.
 */
function pathUnescape(s: string): string | null {
    if (BAD_ESCAPE.test(s)) return null;
    try {
        return decodeURIComponent(s);
    } catch {
        return s.replace(/%([0-9A-Fa-f]{2})/g, (_, h: string) => {
            const b = parseInt(h, 16);
            return b < 0x80 ? String.fromCharCode(b) : '\uFFFD';
        });
    }
}

/** parseRelayPath: the broker (`name~id`, or a name alone), then exactly `SEMP` or `SEMP/v2/...`. */
export function parseRelayPath(escaped: string): RelayPath | null {
    if (!escaped.startsWith(RELAY_PREFIX)) return null;
    const segs = escaped.slice(RELAY_PREFIX.length).split('/');
    const decoded: string[] = [];
    for (const s of segs) {
        const d = pathUnescape(s);
        if (d === null || !safeSegment(d)) return null;
        decoded.push(d);
    }
    const conn = parseConnSegment(decoded[0]);
    if (!conn || decoded.length < 2 || decoded[1] !== 'SEMP') return null;
    const tail = decoded.slice(1);
    const v1 = tail.length === 1;
    if (!v1 && (tail.length < 3 || tail[1] !== 'v2')) return null;
    return { broker: conn.name, id: conn.id, rawTail: '/' + segs.slice(1).join('/'), v1 };
}

/** url.ParseQuery's refusals: a `;` separator or a bad escape. */
function queryOk(q: string): boolean {
    return !q.includes(';') && !BAD_ESCAPE.test(q);
}

/** The `<?xml ...?>` declaration encoding/xml refuses: a version but 1.0, an encoding but UTF-8 (no CharsetReader). */
function declRefused(body: string): boolean {
    for (const m of body.matchAll(/<\?xml(\s[^?]*)?\?>/g)) {
        const attr = (name: string) => new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`).exec(m[1] ?? '')?.[2];
        const ver = attr('version');
        const enc = attr('encoding');
        if ((ver !== undefined && ver !== '1.0') || (enc !== undefined && enc.toLowerCase() !== 'utf-8')) return true;
    }
    return false;
}

/**
 * isShowRPC: one `<rpc>` root holding exactly one `<show>`, no namespace, no
 * text outside `<show>` (CDATA is text, as encoding/xml reads it). Not
 * mirrored: a repeated attribute, which DOMParser refuses and encoding/xml
 * lets through.
 */
export function isShowRpc(body: string): boolean {
    if (/<!(?!\[CDATA\[)/.test(body.replace(/<!--[\s\S]*?-->/g, ''))) return false;   // a directive (DOCTYPE)
    if (declRefused(body)) return false;
    const doc = new DOMParser().parseFromString(body, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return false;
    const root = doc.documentElement;
    if (root.namespaceURI || root.localName !== 'rpc') return false;
    let commands = 0;
    for (const n of Array.from(root.childNodes)) {
        if (n.nodeType === Node.ELEMENT_NODE) {
            if ((n as Element).localName !== 'show') return false;
            commands++;
        } else if ((n.nodeType === Node.TEXT_NODE || n.nodeType === Node.CDATA_SECTION_NODE) && (n.textContent ?? '').trim() !== '') {
            return false;
        }
    }
    return commands === 1 && Array.from(root.getElementsByTagName('*')).every(e => !e.namespaceURI);
}

const refuse = (status: number, error: string): GatewayResponse => ({ status, json: { error } });

/** A scripted broker's answer: a status, headers and a body, or an error in place of an answer. */
export interface UpstreamAnswer { status?: number; headers?: Record<string, string>; body?: string; error?: string }

/** The broker a test scripts: it is told the request the relay would send. */
export type Upstream = (call: { method: string; url: string; body: string }) => UpstreamAnswer;

/** relayResponseHeaders: what of the broker's answer reaches the browser. */
const RELAY_RESPONSE_HEADERS = ['Content-Type', 'Content-Length', 'Content-Encoding', 'Last-Modified'];

const headerOf = (h: Record<string, string> | undefined, name: string): string | undefined =>
    Object.entries(h ?? {}).find(([k]) => k.toLowerCase() === name.toLowerCase())?.[1];

/** forward: a failure, a redirect or an interim answer is upstream_unavailable, a 401 or 407 upstream_auth. */
function forward(a: UpstreamAnswer): GatewayResponse {
    const status = a.status ?? 0;
    if (a.error !== undefined || status < 200 || (status >= 300 && status < 400)) return refuse(502, 'upstream_unavailable');
    if (status === 401 || status === 407) return refuse(502, 'upstream_auth');
    const headers: Record<string, string> = {};
    for (const k of RELAY_RESPONSE_HEADERS) {
        const v = headerOf(a.headers, k);
        if (v !== undefined) headers[k] = v;
    }
    headers['X-Content-Type-Options'] = 'nosniff';
    headers['Content-Security-Policy'] = "default-src 'none'; sandbox";
    return { status, text: a.body ?? '', headers };
}

/**
 * Answer one relayed request for a signed-in user. `target` finds the broker
 * the user may use (null: the same 404 as an unknown one); `unreachable` is the
 * control panel's fault.
 */
export async function relay(
    req: GatewayRequest,
    target: (broker: string, id?: string) => ConnTarget | null,
    unreachable: boolean,
    upstream?: Upstream,
): Promise<GatewayResponse> {
    const p = parseRelayPath(req.path);
    if (!p) return refuse(404, 'not_found');
    if (!queryOk(req.query)) return refuse(400, 'bad_request');
    const method = req.method.toUpperCase();
    if (p.v1 ? method !== 'POST' || !isShowRpc(req.body) : method !== 'GET' && method !== 'HEAD') {
        return refuse(403, 'read_only');
    }
    const t = target(p.broker, p.id);
    if (!t) return refuse(404, 'not_found');
    // The connection's URL path stands in front of the path asked for. The demo
    // broker has no proxy in front of it and answers whatever the path is.
    const at = `${t.scheme}://${t.host}:${t.port}`;
    const asked = `${p.rawTail}${req.query ? `?${req.query}` : ''}`;
    if (upstream) return forward(upstream({ method, url: `${at}${t.path}${asked}`, body: p.v1 ? req.body : '' }));

    await delay();
    // What the broker would answer, mapped as the gateway maps it.
    if (unreachable) return refuse(502, 'upstream_unavailable');
    if (scenario.fault === FAULT.SEMP_UNAUTHORIZED) return refuse(502, 'upstream_auth');
    if (scenario.fault === FAULT.SEMP_ERROR) return { status: 500, text: 'Internal error', contentType: 'text/plain' };

    if (p.v1) return { status: 200, text: handleSempV1(req.body, t.data), contentType: 'application/xml' };
    const page = handleSempV2(new URL(`${at}${asked}`), t.data) ?? { data: [], meta: {} };
    return method === 'HEAD' ? { status: 200, contentType: 'application/json' } : { status: 200, json: page };
}
