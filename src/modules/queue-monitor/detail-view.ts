/**
 * Pure pieces of the queue popup: the change marks between two polls and the
 * HTML strings of its body. No DOM access; `detail.ts` puts the strings where
 * they belong. Every name that comes from the broker goes through
 * `escapeHtml`, and a figure the broker did not report is written as a dash,
 * as the table writes it.
 */
import { escapeHtml, formatBytes } from '../../core/utils';
import type { QueueConsumer, QueueDetail, QueueThreshold } from './parse';
import { MAX_RENDERED_ROWS, changeMark, formatCount, formatPercent, limitFormat, quotaPercent } from './table';

/** The figures of the popup that carry a rose or fell mark. */
export type DeltaField = 'msgs' | 'usage' | 'highWater' | 'unacked' | 'binds' | 'rx' | 'tx' | 'rxBytes' | 'txBytes';

/** The change of each marked figure since the previous poll (now minus before). */
export type DetailDeltas = Partial<Record<DeltaField, number>>;

const DELTA_FIELDS: readonly DeltaField[] = ['msgs', 'usage', 'highWater', 'unacked', 'binds', 'rx', 'tx', 'rxBytes', 'txBytes'];

/** What the popup shows of the topic subscriptions: the last list read and the last read's failure, if any. */
export type TopicsView =
    | { topics: string[]; readAt: Date; error: string | null }
    | { topics: null; error: string | null };

/** The change of every marked figure whose two values are known and differ. */
export function diffDetail(previous: QueueDetail | null, current: QueueDetail): DetailDeltas {
    const deltas: DetailDeltas = {};
    if (!previous) return deltas;
    for (const field of DELTA_FIELDS) {
        const was = previous[field];
        const now = current[field];
        if (typeof was === 'number' && typeof now === 'number' && was !== now) deltas[field] = now - was;
    }
    return deltas;
}

/** A time of day as the status lines write it: `10:42:07`. */
export function formatClock(at: Date): string {
    return at.toLocaleTimeString('en-GB', { hour12: false });
}

function formatRate(value: number): string {
    return `${value.toLocaleString('en-GB', { maximumFractionDigits: 1 })} msg/s`;
}

function formatByteRate(value: number): string {
    return `${formatBytes(value)}/s`;
}

function pad(value: number): string {
    return String(value).padStart(2, '0');
}

function yesNo(value: boolean | null): string {
    return value === null ? '-' : value ? 'Yes' : 'No';
}

function orDash(value: string | null): string {
    return value === null ? '-' : value;
}

/** `value` written by `format`, or a dash. */
function figure(value: number | null, format: (n: number) => string): string {
    return value === null ? '-' : format(value);
}

function thresholdText(alert: QueueThreshold | null): string {
    if (!alert || alert.set === null) return '-';
    return alert.clear === null ? `at ${alert.set}%` : `at ${alert.set}%, clears at ${alert.clear}%`;
}

/** The share of the quota the spool uses: its text and its meter width (0 to 100); null when it is unknown. */
function quotaShare(detail: QueueDetail): { text: string; percent: number } | null {
    const percent = quotaPercent(detail);
    if (percent === null) return null;
    return { text: `${formatPercent(percent)} of the ${figure(detail.quotaMb, formatCount)} MB quota`, percent };
}

interface StatOptions {
    /** A second line under the figure. */
    sub?: string | null;
    /** Meter fill, 0 to 100. Applied to the element by `detail.ts`, never written as a style attribute. */
    meter?: number;
}

function stat(label: string, value: number | null, format: (n: number) => string, delta: number | undefined, options: StatOptions = {}): string {
    const change = changeMark(delta, format);
    const sub = options.sub ? `<div class="qmon-stat-sub">${escapeHtml(options.sub)}</div>` : '';
    const meter = options.meter === undefined ? '' : `<div class="qmon-meter"><span data-meter="${options.meter.toFixed(1)}"></span></div>`;
    return `<div class="qmon-stat"><div class="qmon-stat-label">${escapeHtml(label)}</div>`
        + `<div class="qmon-stat-value${change.cls}"${change.title}><span>${escapeHtml(figure(value, format))}</span><span class="qmon-mark">${change.arrow}</span></div>`
        + `${sub}${meter}</div>`;
}

function box(title: string, state: boolean | null | undefined, body: string, main = false): string {
    // `undefined` has no state badge; `null` is a state the broker did not report.
    let badge = '';
    if (state !== undefined) {
        const text = state === null ? '-' : state ? 'On' : 'Off';
        badge = `<span class="qmon-state${state === false ? ' qmon-state-off' : ''}">${text}</span>`;
    }
    return `<div class="qmon-box${main ? ' qmon-box-main' : ''}"><div class="qmon-box-head"><span>${escapeHtml(title)}</span>${badge}</div>${body}</div>`;
}

function averageOf(value: number | null, format: (n: number) => string): string {
    return `Average ${figure(value, format)}`;
}

function valuesHtml(detail: QueueDetail, deltas: DetailDeltas): string {
    const share = quotaShare(detail);
    const incoming = stat('Messages', detail.rx, formatRate, deltas.rx, { sub: averageOf(detail.avgRx, formatRate) })
        + stat('Bytes', detail.rxBytes, formatByteRate, deltas.rxBytes, { sub: averageOf(detail.avgRxBytes, formatByteRate) });
    const inQueue = stat('Messages', detail.msgs, formatCount, deltas.msgs)
        + stat('Spool usage', detail.usage, formatBytes, deltas.usage, { sub: share?.text ?? null, meter: share?.percent })
        + stat('Highest usage', detail.highWater, formatBytes, deltas.highWater)
        + stat('Not acknowledged', detail.unacked, formatCount, deltas.unacked);
    const outgoing = stat('Messages', detail.tx, formatRate, deltas.tx, { sub: averageOf(detail.avgTx, formatRate) })
        + stat('Bytes', detail.txBytes, formatByteRate, deltas.txBytes, { sub: averageOf(detail.avgTxBytes, formatByteRate) })
        + stat('Consumers', detail.binds, formatCount, deltas.binds, {
            sub: detail.maxBinds === null ? null : `of ${formatCount(detail.maxBinds)} allowed`,
        });
    return '<div class="qmon-detail-section"><div class="qmon-flow">'
        + box('Incoming', detail.ingress, incoming)
        + box('In the queue', undefined, inQueue, true)
        + box('Outgoing', detail.egress, outgoing)
        + '</div></div>';
}

/** The moment a client bound, in the browser's time zone, to the minute; the broker's own text when it gave no epoch seconds. */
function connectedSince(consumer: QueueConsumer): string {
    if (consumer.connectSeconds === null) return orDash(consumer.connectTime);
    const at = new Date(consumer.connectSeconds * 1000);
    return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())} ${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

function moreRow(columns: number, shown: number, total: number, what: string): string {
    return total <= shown ? '' : `<tr class="qmon-more"><td colspan="${columns}">Showing the first ${formatCount(shown)} of ${formatCount(total)} ${what}.</td></tr>`;
}

function consumersHtml(consumers: readonly QueueConsumer[]): string {
    const rows = consumers.length === 0
        ? '<tr class="qmon-empty"><td colspan="5">No consumer is bound to this queue.</td></tr>'
        : consumers.slice(0, MAX_RENDERED_ROWS).map(c => `<tr><td class="qmon-wrap">${escapeHtml(c.name)}</td><td>${escapeHtml(orDash(c.state))}</td>`
            + `<td>${escapeHtml(connectedSince(c))}</td>`
            + `<td class="qmon-num">${escapeHtml(figure(c.flowId, String))}</td><td class="qmon-num">${escapeHtml(figure(c.windowSize, formatCount))}</td></tr>`).join('')
            + moreRow(5, MAX_RENDERED_ROWS, consumers.length, 'consumers');
    return `<div class="qmon-detail-section"><h4>Consumers (${formatCount(consumers.length)})</h4><div class="data-table-frame">`
        + '<table class="data-table qmon-detail-table"><thead><tr><th scope="col">Client</th><th scope="col">State</th><th scope="col">Connected since</th>'
        + '<th scope="col" class="qmon-num">Flow ID</th><th scope="col" class="qmon-num">Window</th></tr></thead>'
        + `<tbody>${rows}</tbody></table></div></div>`;
}

function topicsHtml(view: TopicsView): string {
    const failure = view.error === null ? '' : `<p class="qmon-detail-note qmon-error">${escapeHtml(`Could not read the topic subscriptions: ${view.error}`)}</p>`;
    if (view.topics === null) {
        const waiting = view.error === null ? '<p class="qmon-detail-note">Reading the topic subscriptions...</p>' : '';
        return `<div class="qmon-detail-section"><h4>Topic subscriptions</h4>${waiting}${failure}</div>`;
    }
    const rows = view.topics.length === 0
        ? '<tr class="qmon-empty"><td>This queue has no topic subscription.</td></tr>'
        : view.topics.slice(0, MAX_RENDERED_ROWS).map(t => `<tr><td class="qmon-wrap">${escapeHtml(t)}</td></tr>`).join('')
            + moreRow(1, MAX_RENDERED_ROWS, view.topics.length, 'topic subscriptions');
    return `<div class="qmon-detail-section"><h4>Topic subscriptions (${formatCount(view.topics.length)})</h4><div class="data-table-frame">`
        + `<table class="data-table qmon-detail-table"><thead><tr><th scope="col">Topic</th></tr></thead><tbody>${rows}</tbody></table></div>`
        + `<p class="qmon-detail-note">Read at ${escapeHtml(formatClock(view.readAt))}.</p>${failure}</div>`;
}

function settingsHtml(detail: QueueDetail): string {
    const prop = (label: string, value: string): string => `<div class="qmon-prop"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
    return '<div class="qmon-detail-section"><h4>Settings</h4><dl class="qmon-props">'
        + prop('Access type', orDash(detail.access))
        + prop('Durable', yesNo(detail.durable))
        + prop('Owner', orDash(detail.owner))
        + prop('Permission for other users', orDash(detail.permission))
        + prop('Quota', figure(detail.quotaMb, n => `${formatCount(n)} MB`))
        + prop('Maximum message size', figure(detail.maxMsgSize, n => `${formatCount(n)} bytes`))
        + prop('Maximum consumers', figure(detail.maxBinds, formatCount))
        + prop('Maximum unacknowledged per consumer', figure(detail.maxUnacked, formatCount))
        + prop('Dead message queue', detail.deadMessageQueue ?? 'None')
        + prop('Respect TTL', yesNo(detail.respectTtl))
        + prop('Maximum TTL', figure(detail.maxTtl, limitFormat(' s')))
        + prop('Redelivery', yesNo(detail.redelivery))
        + prop('Maximum redeliveries', figure(detail.maxRedelivery, limitFormat('')))
        + prop('Delivery delay', figure(detail.deliveryDelay, n => `${formatCount(n)} s`))
        + prop('Reject to sender on discard', yesNo(detail.rejectOnDiscard))
        + prop('Spool usage alert', thresholdText(detail.spoolAlert))
        + prop('Consumer count alert', thresholdText(detail.bindAlert))
        + '</dl></div>';
}

/** The popup's body for one read of the queue: the changing values, the consumers, the topic subscriptions, then the settings. */
export function detailHtml(detail: QueueDetail, deltas: DetailDeltas, topics: TopicsView): string {
    return valuesHtml(detail, deltas) + consumersHtml(detail.consumers) + topicsHtml(topics) + settingsHtml(detail);
}

/** The body before the first read has come back. */
export function loadingHtml(): string {
    return '<p class="qmon-detail-message">Reading the queue...</p>';
}

/** The body when the broker lists no such queue. */
export function missingHtml(): string {
    return '<p class="qmon-detail-message">This queue is not on the broker. It may have been deleted, or you may not have access to it.</p>';
}
