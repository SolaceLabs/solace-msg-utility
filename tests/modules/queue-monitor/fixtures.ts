/**
 * Builders for the SEMP v1 replies the Queue Monitor reads, and row and
 * detail factories. A queue without `name` or `vpn` leaves that element out.
 */
import type { QueueConsumer, QueueDetail, QueueRow } from '../../../src/modules/queue-monitor/parse';

export interface QueueXml {
    name?: string;
    vpn?: string;
    /** Child elements of `<info>` (detail) or of `<rates><qendpt-data-rates>` (rates); omitted for rates means no `<rates>` element. */
    fields?: Record<string, string>;
    /** Raw XML added at the end of `<info>` (detail only): `<event>` and `<clients>`. */
    extra?: string;
}

/** What `show queue ... detail` reports for a busy queue: its figures and its settings. */
export const DETAIL_FIELDS: Record<string, string> = {
    'num-messages-spooled': '1200',
    'current-spool-usage-in-bytes': '2048000',
    'high-water-mark-in-bytes': '5242880',
    'topic-subscription-count': '2',
    'bind-count': '3',
    'ingress-config-status': 'Up',
    'egress-config-status': 'Down',
    'quota': '5000',
    'total-delivered-unacked-msgs': '8',
    'max-bind-count': '1000',
    'access-type': 'exclusive',
    'durable': 'true',
    'owner': 'app-orders',
    'others-permission': 'Consume (1100)',
    'max-message-size': '10000000',
    'max-delivered-unacked-msgs-per-flow': '10000',
    'dead-message-queue': '#DEAD_MSG_QUEUE',
    'respect-ttl': 'No',
    'max-ttl': '3600',
    'redelivery': 'Yes',
    'max-redelivery': '5',
    'delivery-delay': '30',
    'reject-msg-to-sender-on-discard': 'Yes',
};

/** What `show queue ... rates` reports for the same queue. */
export const RATE_FIELDS: Record<string, string> = {
    'current-ingress-rate-per-second': '12',
    'current-egress-rate-per-second': '7',
    'average-ingress-rate-per-minute': '10.5',
    'average-egress-rate-per-minute': '6',
    'current-ingress-byte-rate-per-second': '1536',
    'current-egress-byte-rate-per-second': '900',
    'average-ingress-byte-rate-per-minute': '1200',
    'average-egress-byte-rate-per-minute': '800',
};

export function xmlEscape(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function elements(fields: Record<string, string>): string {
    return Object.entries(fields).map(([name, text]) => `<${name}>${xmlEscape(text)}</${name}>`).join('');
}

/** An `<event>` element holding one `<event-thresholds>` per `[name, set, clear]`. */
export function eventXml(thresholds: [string, string, string][]): string {
    return `<event>${thresholds.map(([name, set, clear]) =>
        `<event-thresholds><name>${name}</name><set-percentage>${set}</set-percentage><clear-percentage>${clear}</clear-percentage></event-thresholds>`,
    ).join('')}</event>`;
}

/** A `<clients>` element holding one `<client>` per entry, and a `<count>`. */
export function clientsXml(clients: Record<string, string>[]): string {
    return `<clients>${clients.map(c => `<client>${elements(c)}</client>`).join('')}<count>${clients.length}</count></clients>`;
}

/** The two consumers and three alerts of the busy queue. */
export const CLIENTS: Record<string, string>[] = [
    {
        'name': 'client-a', 'is-active': 'Active-Consumer', 'deliver-from': '#msgs', 'window-size': '255',
        'connect-time': '2026-11-27 21:04:42 +08', 'connect-time-seconds': '1795784682', 'flow-id': '19',
    },
    {
        'name': 'client-b', 'is-active': 'Active-Browser', 'window-size': '1', 'connect-time': '2026-11-28 09:00:00 +08',
        'connect-time-seconds': '1795827600', 'flow-id': '20',
    },
];
export const THRESHOLDS: [string, string, string][] = [
    ['bind-count', '80', '60'],
    ['spool-usage', '25', '18'],
    ['reject-low-priority-msg-limit', '80', '60'],
];
export const INFO_EXTRA = eventXml(THRESHOLDS) + clientsXml(CLIENTS);

function head(q: QueueXml): string {
    return (q.name === undefined ? '' : `<name>${xmlEscape(q.name)}</name>`);
}

function vpnElement(q: QueueXml): string {
    return q.vpn === undefined ? '' : `<message-vpn>${xmlEscape(q.vpn)}</message-vpn>`;
}

function reply(queues: string, moreCookieBody?: string): string {
    const cookie = moreCookieBody === undefined ? '' : `<more-cookie>${moreCookieBody}</more-cookie>`;
    return `<rpc-reply semp-version="soltr/10_25_0VMR"><rpc><show><queue><queues>${queues}</queues></queue></show></rpc>${cookie}<execute-result code="ok"/></rpc-reply>`;
}

/** A `show queue ... detail` reply: one `<queue>` per entry, `fields` under `<info>`. */
export function detailReply(queues: QueueXml[], moreCookieBody?: string): string {
    return reply(queues.map(q =>
        `<queue>${head(q)}<info>${vpnElement(q)}${elements(q.fields ?? {})}${q.extra ?? ''}</info></queue>`,
    ).join(''), moreCookieBody);
}

/** A `show queue ... rates` reply: `fields` under `<rates><qendpt-data-rates>`. */
export function ratesReply(queues: QueueXml[], moreCookieBody?: string): string {
    return reply(queues.map(q => {
        const rates = q.fields === undefined ? '' : `<rates><qendpt-data-rates>${elements(q.fields)}</qendpt-data-rates></rates>`;
        return `<queue>${head(q)}<info>${vpnElement(q)}</info>${rates}</queue>`;
    }).join(''), moreCookieBody);
}

/** A `show queue ... subscriptions` reply: one `<queue>` per entry with a `<subscription>` per topic. */
export function subscriptionsReply(queues: { name: string; vpn: string; topics: string[] }[], moreCookieBody?: string): string {
    return reply(queues.map(q =>
        `<queue><name>${xmlEscape(q.name)}</name><info><message-vpn>${xmlEscape(q.vpn)}</message-vpn></info>`
        + `<subscriptions>${q.topics.map(t => `<subscription><topic>${xmlEscape(t)}</topic></subscription>`).join('')}</subscriptions></queue>`,
    ).join(''), moreCookieBody);
}

export function parseXml(xml: string): XMLDocument {
    return new DOMParser().parseFromString(xml, 'text/xml');
}

/** What `detailRows` reads from `DETAIL_FIELDS`; override what a test cares about. */
export function makeRow(overrides: Partial<QueueRow> = {}): QueueRow {
    return {
        vpn: 'vpn-1', queue: 'orders.new',
        msgs: 1200, usage: 2048000, highWater: 5242880,
        quotaMb: 5000, maxMsgSize: 10000000,
        topicCount: 2, binds: 3, ingress: true, egress: false,
        unacked: 8, access: 'exclusive', maxBinds: 1000, maxUnacked: 10000,
        deadMessageQueue: '#DEAD_MSG_QUEUE', respectTtl: false, maxTtl: 3600, redelivery: true, maxRedelivery: 5,
        deliveryDelay: 30, rejectOnDiscard: true,
        owner: 'app-orders', permission: 'Consume (1100)', durable: true,
        ...overrides,
    };
}

/** The fields of a row the broker reported nothing for, apart from its names. */
export const UNREPORTED: Omit<QueueRow, 'vpn' | 'queue'> = {
    msgs: null, usage: null, highWater: null, quotaMb: null, maxMsgSize: null,
    topicCount: null, binds: null, ingress: null, egress: null,
    unacked: null, access: null, maxBinds: null, maxUnacked: null,
    deadMessageQueue: null, respectTtl: null, maxTtl: null, redelivery: null, maxRedelivery: null,
    deliveryDelay: null, rejectOnDiscard: null,
    owner: null, permission: null, durable: null,
};

/** What `parseQueueInfo` reads from `DETAIL_FIELDS` and `INFO_EXTRA`, with the rates of `RATE_FIELDS`. */
export function makeDetail(overrides: Partial<QueueDetail> = {}): QueueDetail {
    const consumers: QueueConsumer[] = [
        { name: 'client-a', state: 'Active-Consumer', connectTime: '2026-11-27 21:04:42 +08', connectSeconds: 1795784682, flowId: 19, windowSize: 255 },
        { name: 'client-b', state: 'Active-Browser', connectTime: '2026-11-28 09:00:00 +08', connectSeconds: 1795827600, flowId: 20, windowSize: 1 },
    ];
    return {
        ...makeRow(),
        consumers,
        spoolAlert: { set: 25, clear: 18 }, bindAlert: { set: 80, clear: 60 },
        rx: 12, tx: 7, avgRx: 10.5, avgTx: 6,
        rxBytes: 1536, txBytes: 900, avgRxBytes: 1200, avgTxBytes: 800,
        ...overrides,
    };
}
