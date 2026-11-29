/**
 * Pure SEMP v1 reply parsers for the Queue Monitor: `show queue ... detail`
 * for the table's rows, and, for one queue's popup, `show queue ... detail`
 * (every figure, setting and consumer) and `show queue ... rates`
 * (throughput). Split from the service so the XML logic can be unit-tested
 * without mocking fetch.
 *
 * Each reply has tables mapping a field to the element that holds it, and one
 * reader that walks a table, so a correction to an element name is a one-line
 * edit. A missing or unreadable element is null, never zero, and never throws.
 */

/** One queue's row in the table. A value the broker did not report is null. */
export interface QueueRow {
    vpn: string;
    queue: string;
    msgs: number | null;
    /** Bytes. */
    usage: number | null;
    /** Bytes. */
    highWater: number | null;
    binds: number | null;
    ingress: boolean | null;
    egress: boolean | null;
}

/** The eight throughput figures of one queue. */
export interface QueueRates {
    /** Messages per second, now. */
    rx: number | null;
    tx: number | null;
    /** Messages per second, averaged over the last minute. */
    avgRx: number | null;
    avgTx: number | null;
    /** Bytes per second, now. */
    rxBytes: number | null;
    txBytes: number | null;
    /** Bytes per second, averaged over the last minute. */
    avgRxBytes: number | null;
    avgTxBytes: number | null;
}

/** One alert of a queue: the percentage that raises it and the one that clears it. */
export interface QueueThreshold {
    set: number | null;
    clear: number | null;
}

/** The settings of a queue that a poll does not change. */
export interface QueueSettings {
    /** The broker's text, e.g. `exclusive` or `non-exclusive`. */
    access: string | null;
    durable: boolean | null;
    owner: string | null;
    /** The broker's text, e.g. `Consume (1100)`. */
    permission: string | null;
    /** Bytes. */
    maxMsgSize: number | null;
    /** Per consumer. */
    maxUnacked: number | null;
    /** Null when the queue has none. */
    deadMessageQueue: string | null;
    respectTtl: boolean | null;
    /** Seconds; 0 means no limit. */
    maxTtl: number | null;
    redelivery: boolean | null;
    /** 0 means no limit. */
    maxRedelivery: number | null;
    /** Seconds. */
    deliveryDelay: number | null;
    rejectOnDiscard: boolean | null;
    /** The spool usage alert; null when the reply lists none. */
    spoolAlert: QueueThreshold | null;
    /** The consumer count alert; null when the reply lists none. */
    bindAlert: QueueThreshold | null;
}

/** One client bound to a queue. */
export interface QueueConsumer {
    name: string;
    /** The broker's text: `Active-Consumer` or `Active-Browser`. */
    state: string | null;
    /** The broker's own text for when the client bound. */
    connectTime: string | null;
    /** Epoch seconds of the same moment. */
    connectSeconds: number | null;
    flowId: number | null;
    windowSize: number | null;
}

/** What the `detail` reply of one queue holds, apart from the throughput. */
export interface QueueInfo extends QueueRow {
    /** MB. */
    quotaMb: number | null;
    /** Delivered messages not yet acknowledged. */
    unacked: number | null;
    maxBinds: number | null;
    /** The number of topic subscriptions; a change tells the caller to read them again. */
    topicCount: number | null;
    consumers: QueueConsumer[];
    settings: QueueSettings;
}

/** Everything the popup of one queue shows that changes from poll to poll. */
export type QueueDetail = QueueInfo & QueueRates;

type Reading = number | boolean | string | null;

interface FieldSpec {
    field: string;
    /** The child element holding the value. */
    element: string;
    /**
     * `status` reads Up / Down; `flag` reads Yes / No (or true / false);
     * `text` reads text, blank being null; `number` (the default) reads a number.
     */
    read?: 'status' | 'flag' | 'text';
}

/** Under `<queue><info>`: the table's row. */
const ROW_FIELDS: readonly FieldSpec[] = [
    { field: 'msgs', element: 'num-messages-spooled' },
    { field: 'usage', element: 'current-spool-usage-in-bytes' },
    { field: 'highWater', element: 'high-water-mark-in-bytes' },
    { field: 'binds', element: 'bind-count' },
    { field: 'ingress', element: 'ingress-config-status', read: 'status' },
    { field: 'egress', element: 'egress-config-status', read: 'status' },
];

/** Under `<queue><info>`: the figures the popup adds to the row's. */
const INFO_FIELDS: readonly FieldSpec[] = [
    { field: 'quotaMb', element: 'quota' },
    { field: 'unacked', element: 'total-delivered-unacked-msgs' },
    { field: 'maxBinds', element: 'max-bind-count' },
    { field: 'topicCount', element: 'topic-subscription-count' },
];

/** Under `<queue><info>`: the settings. */
const SETTINGS_FIELDS: readonly FieldSpec[] = [
    { field: 'access', element: 'access-type', read: 'text' },
    { field: 'durable', element: 'durable', read: 'flag' },
    { field: 'owner', element: 'owner', read: 'text' },
    { field: 'permission', element: 'others-permission', read: 'text' },
    { field: 'maxMsgSize', element: 'max-message-size' },
    { field: 'maxUnacked', element: 'max-delivered-unacked-msgs-per-flow' },
    { field: 'deadMessageQueue', element: 'dead-message-queue', read: 'text' },
    { field: 'respectTtl', element: 'respect-ttl', read: 'flag' },
    { field: 'maxTtl', element: 'max-ttl' },
    { field: 'redelivery', element: 'redelivery', read: 'flag' },
    { field: 'maxRedelivery', element: 'max-redelivery' },
    { field: 'deliveryDelay', element: 'delivery-delay' },
    { field: 'rejectOnDiscard', element: 'reject-msg-to-sender-on-discard', read: 'flag' },
];

/** Under `<queue><info><event><event-thresholds>`: each alert's percentages. */
const THRESHOLD_FIELDS: readonly FieldSpec[] = [
    { field: 'set', element: 'set-percentage' },
    { field: 'clear', element: 'clear-percentage' },
];

/** Under `<queue><info><clients><client>`. */
const CONSUMER_FIELDS: readonly FieldSpec[] = [
    { field: 'state', element: 'is-active', read: 'text' },
    { field: 'connectTime', element: 'connect-time', read: 'text' },
    { field: 'connectSeconds', element: 'connect-time-seconds' },
    { field: 'flowId', element: 'flow-id' },
    { field: 'windowSize', element: 'window-size' },
];

/** Under `<queue><rates><qendpt-data-rates>` in the rates reply. */
const RATE_FIELDS: readonly FieldSpec[] = [
    { field: 'rx', element: 'current-ingress-rate-per-second' },
    { field: 'tx', element: 'current-egress-rate-per-second' },
    { field: 'avgRx', element: 'average-ingress-rate-per-minute' },
    { field: 'avgTx', element: 'average-egress-rate-per-minute' },
    { field: 'rxBytes', element: 'current-ingress-byte-rate-per-second' },
    { field: 'txBytes', element: 'current-egress-byte-rate-per-second' },
    { field: 'avgRxBytes', element: 'average-ingress-byte-rate-per-minute' },
    { field: 'avgTxBytes', element: 'average-egress-byte-rate-per-minute' },
];

/** The rates of a queue the rates reply did not list. */
export const NO_RATES: QueueRates = {
    rx: null, tx: null, avgRx: null, avgTx: null,
    rxBytes: null, txBytes: null, avgRxBytes: null, avgTxBytes: null,
};

export function rowKey(row: { vpn: string; queue: string }): string {
    return `${row.vpn}/${row.queue}`;
}

function readText(node: Element | null | undefined): string | null {
    return node?.textContent?.trim() || null;
}

function readNumber(node: Element | null | undefined): number | null {
    const txt = readText(node);
    if (txt === null) return null;
    const n = Number(txt);
    return Number.isFinite(n) ? n : null;
}

function readStatus(node: Element | null | undefined): boolean | null {
    const txt = readText(node)?.toLowerCase();
    if (txt === 'up') return true;
    if (txt === 'down') return false;
    return null;
}

function readFlag(node: Element | null | undefined): boolean | null {
    const txt = readText(node)?.toLowerCase();
    if (txt === 'yes' || txt === 'true') return true;
    if (txt === 'no' || txt === 'false') return false;
    return null;
}

/** Walk a table over `parent`: field name -> the value of its element. */
function readFields<T>(parent: Element | null, table: readonly FieldSpec[]): T {
    const out: Record<string, Reading> = {};
    for (const spec of table) {
        const node = parent?.querySelector(`:scope > ${spec.element}`);
        if (spec.read === 'status') out[spec.field] = readStatus(node);
        else if (spec.read === 'flag') out[spec.field] = readFlag(node);
        else if (spec.read === 'text') out[spec.field] = readText(node);
        else out[spec.field] = readNumber(node);
    }
    return out as unknown as T;
}

/** Each listed queue that has a name, an `<info>` and a message VPN. */
function listedQueues(doc: XMLDocument): { vpn: string; queue: string; node: Element; info: Element }[] {
    const found: { vpn: string; queue: string; node: Element; info: Element }[] = [];
    doc.querySelectorAll('rpc-reply > rpc > show > queue > queues > queue').forEach(node => {
        const info = node.querySelector(':scope > info');
        const vpn = info?.querySelector(':scope > message-vpn')?.textContent?.trim();
        const queue = node.querySelector(':scope > name')?.textContent?.trim();
        if (!info || !vpn || !queue) return;
        found.push({ vpn, queue, node, info });
    });
    return found;
}

/** The entry of the named queue in a VPN: both names must equal the asked ones, as the broker takes a name for a pattern. */
function listedQueue(doc: XMLDocument, vpn: string, queue: string) {
    return listedQueues(doc).find(q => q.vpn === vpn && q.queue === queue) ?? null;
}

/** Spool and consumer figures from a `show queue ... detail` reply, one row per listed queue. */
export function detailRows(doc: XMLDocument): QueueRow[] {
    return listedQueues(doc).map(({ vpn, queue, info }) => ({
        vpn,
        queue,
        ...readFields<Omit<QueueRow, 'vpn' | 'queue'>>(info, ROW_FIELDS),
    }));
}

/** An alert of the queue by its name, or null when the reply lists none of that name. */
function readThreshold(info: Element, name: string): QueueThreshold | null {
    const found = [...info.querySelectorAll(':scope > event > event-thresholds')]
        .find(t => t.querySelector(':scope > name')?.textContent?.trim() === name);
    return found ? readFields<QueueThreshold>(found, THRESHOLD_FIELDS) : null;
}

/** The clients bound to the queue, in reply order; a client with no name is left out. */
function readConsumers(info: Element): QueueConsumer[] {
    const consumers: QueueConsumer[] = [];
    info.querySelectorAll(':scope > clients > client').forEach(node => {
        const name = readText(node.querySelector(':scope > name'));
        if (!name) return;
        consumers.push({ name, ...readFields<Omit<QueueConsumer, 'name'>>(node, CONSUMER_FIELDS) });
    });
    return consumers;
}

/**
 * Everything one queue's `show queue ... detail` reply holds, apart from the
 * throughput. The reply to a name may list more than one queue (the broker
 * takes the name for a pattern); the entry whose name and message VPN equal
 * `queue` and `vpn` is read. Null when there is none, for example because the
 * queue was deleted.
 */
export function parseQueueInfo(doc: XMLDocument, vpn: string, queue: string): QueueInfo | null {
    const found = listedQueue(doc, vpn, queue);
    if (!found) return null;
    const info = found.info;
    return {
        vpn,
        queue,
        ...readFields<Omit<QueueRow, 'vpn' | 'queue'>>(info, ROW_FIELDS),
        ...readFields<Pick<QueueInfo, 'quotaMb' | 'unacked' | 'maxBinds' | 'topicCount'>>(info, INFO_FIELDS),
        consumers: readConsumers(info),
        settings: {
            ...readFields<Omit<QueueSettings, 'spoolAlert' | 'bindAlert'>>(info, SETTINGS_FIELDS),
            spoolAlert: readThreshold(info, 'spool-usage'),
            bindAlert: readThreshold(info, 'bind-count'),
        },
    };
}

/**
 * One queue's throughput from a `show queue ... rates` reply, picked as
 * `parseQueueInfo` picks. Null when the reply lists no such queue; every
 * figure is null when the entry holds no rates.
 */
export function parseQueueRates(doc: XMLDocument, vpn: string, queue: string): QueueRates | null {
    const found = listedQueue(doc, vpn, queue);
    if (!found) return null;
    return readFields<QueueRates>(found.node.querySelector(':scope > rates > qendpt-data-rates'), RATE_FIELDS);
}
