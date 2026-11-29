/**
 * SEMP v1 RPC responses.
 *
 * The real parsers run against these — `queue-copy/service-verify.ts`,
 * `core/services/semp-subscriptions.ts` and `queue-monitor/parse.ts` are not
 * mocked -- so the element nesting has to match what those `querySelector`
 * paths expect exactly.
 *
 * One deliberate piece of un-tidiness: the `<detail/>` response reports
 * `newest-msg-id` as `0`. That is the broker bug the product works around with
 * a second `<messages/><newest/>` RPC. Reporting the true value here would mean
 * the demo never exercises the workaround that ships.
 *
 * Mock-only.
 */
import { allQueues, findQueueAnyVpn, getQueue, queueRates, spoolUsage, vpnOn, type MockQueue } from '../broker/store';
import { DIRECT_BROKER, QUEUE_STATE, queueStateOf } from '../fixtures';

/** Text for an element or a double-quoted attribute value. */
function esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function textOf(xml: string, tag: string): string | null {
    const m = new RegExp(`<${tag}>([^<]*)</${tag}>`).exec(xml);
    return m ? m[1] : null;
}

/** What `esc` wrote, as text again: a request's `<name>` arrives XML-escaped. */
function unesc(s: string): string {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

function executeError(reason: string): string {
    return `<rpc-reply><execute-result code="fail" reason="${esc(reason)}"/></rpc-reply>`;
}

/** The queue an RPC names, on this broker only; `vpn-name` `*` searches it. */
function namedQueue(body: string, broker: string): MockQueue | undefined {
    const name = textOf(body, 'name') ?? '';
    const vpnName = textOf(body, 'vpn-name') ?? '*';
    if (vpnName === '*') return findQueueAnyVpn(name, broker);
    return vpnOn(broker, vpnName) ? getQueue(vpnName, name) : undefined;
}

/** The first consumer binds at this moment (epoch seconds); each next one a minute later. */
const FIRST_CONSUMER_SECONDS = 1_700_000_000;

/** The queue's consumers: `bind-count` of them, named and numbered the same way on every read. */
function clientsXml(q: MockQueue): string {
    const clients = Array.from({ length: q.bindCount }, (_, i) => {
        const seconds = FIRST_CONSUMER_SECONDS + i * 60;
        const text = `${new Date(seconds * 1000).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
        return `<client>
          <name>demo-client-${i + 1}</name>
          <is-active>Active-Consumer</is-active>
          <deliver-from>#msgs</deliver-from>
          <window-size>255</window-size>
          <connect-time>${text}</connect-time>
          <connect-time-seconds>${seconds}</connect-time-seconds>
          <flow-id>${100 + i}</flow-id>
        </client>`;
    }).join('\n        ');
    return `<clients>
        ${clients}
        <count>${q.bindCount}</count>
      </clients>`;
}

/** The alerts every demo queue has: a name, the percentage that raises it and the one that clears it. */
const THRESHOLDS: readonly [string, number, number][] = [
    ['bind-count', 80, 60],
    ['spool-usage', 25, 18],
    ['reject-low-priority-msg-limit', 80, 60],
];

/** The `<info>` of a queue in a detail reply, for the verify probe, the Queue Monitor's list and its one-queue popup alike. */
function queueInfo(q: MockQueue): string {
    const state = queueStateOf(q.vpn, q.name);
    const permission = state === QUEUE_STATE.READ_ONLY ? 'Read-Only' : 'Consume';
    const oldest = q.messages.length ? q.messages[0].id : 0;

    return `<info>
      <message-vpn>${esc(q.vpn)}</message-vpn>
      <num-messages-spooled>${q.messages.length}</num-messages-spooled>
      <current-spool-usage-in-bytes>${spoolUsage(q)}</current-spool-usage-in-bytes>
      <high-water-mark-in-mb>${(q.highWaterBytes / 1048576).toFixed(4)}</high-water-mark-in-mb>
      <high-water-mark-in-bytes>${q.highWaterBytes}</high-water-mark-in-bytes>
      <bind-count>${q.bindCount}</bind-count>
      <max-bind-count>1000</max-bind-count>
      <topic-subscription-count>${q.subscriptions.length}</topic-subscription-count>
      <total-delivered-unacked-msgs>${Math.min(q.messages.length, q.bindCount * 10)}</total-delivered-unacked-msgs>
      <max-delivered-unacked-msgs-per-flow>10000</max-delivered-unacked-msgs-per-flow>
      <ingress-config-status>${state === QUEUE_STATE.PUBLISH_REJECTED ? 'Down' : 'Up'}</ingress-config-status>
      <egress-config-status>${state === QUEUE_STATE.BIND_DENIED ? 'Down' : 'Up'}</egress-config-status>
      <quota>${Math.round(q.quotaBytes / 1024 / 1024)}</quota>
      <max-message-size>${q.maxMessageSize}</max-message-size>
      <oldest-msg-id>${oldest}</oldest-msg-id>
      <newest-msg-id>0</newest-msg-id>
      <others-permission>${permission}</others-permission>
      <owner>${esc(q.owner)}</owner>
      <durable>true</durable>
      <access-type>non-exclusive</access-type>
      <dead-message-queue>#DEAD_MSG_QUEUE</dead-message-queue>
      <respect-ttl>No</respect-ttl>
      <max-ttl>0</max-ttl>
      <redelivery>Yes</redelivery>
      <max-redelivery>0</max-redelivery>
      <delivery-delay>0</delivery-delay>
      <reject-msg-to-sender-on-discard>Yes</reject-msg-to-sender-on-discard>
      <event>
        ${THRESHOLDS.map(([name, set, clear]) => `<event-thresholds><name>${name}</name>`
        + `<set-percentage>${set}</set-percentage><clear-percentage>${clear}</clear-percentage></event-thresholds>`).join('\n        ')}
      </event>
      ${clientsXml(q)}
    </info>`;
}

/** `<show><queue><detail/>` — the queue-copy verify probe. */
function queueDetail(body: string, broker: string): string {
    const q = namedQueue(body, broker);
    if (!q) return executeError(`Unknown Queue '${textOf(body, 'name') ?? ''}'`);

    return `<rpc-reply>
  <rpc><show><queue><queues><queue>
    <name>${esc(q.name)}</name>
    ${queueInfo(q)}
  </queue></queues></queue></show></rpc>
  <execute-result code="ok"/>
</rpc-reply>`;
}

/** The most queues a page of a list reply holds, whatever `<num-elements>` asks: eight makes a Direct `*` request two pages. */
export const MOCK_PAGE_MAX = 8;

/** A glob where `*` matches any run of characters, as a regex anchored at both ends. */
function globRegex(glob: string): RegExp {
    return new RegExp(`^${glob.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
}

/**
 * `<show><queue><name/><vpn-name/><detail/><count/>` and the same with
 * `<rates/>` -- the Queue Monitor's lists. The queues of this broker whose name
 * and VPN match the globs, `<num-elements>` (at most `MOCK_PAGE_MAX`) to a
 * page, paged through `<more-cookie>` with the offset in `<mock-offset>`.
 * Nothing matching is an empty list, not an execute error.
 */
function queueList(body: string, broker: string, view: 'detail' | 'rates'): string {
    const name = unesc(textOf(body, 'name') ?? '*');
    const vpnName = unesc(textOf(body, 'vpn-name') ?? '*');
    const asked = Number(textOf(body, 'num-elements'));
    const size = Math.min(Number.isInteger(asked) && asked > 0 ? asked : 100, MOCK_PAGE_MAX);
    const offset = Number(textOf(body, 'mock-offset') ?? 0);

    const nameRe = globRegex(name);
    const vpnRe = globRegex(vpnName);
    const matching = allQueues(broker).filter(q => nameRe.test(q.name) && vpnRe.test(q.vpn));
    const page = matching.slice(offset, offset + size);

    const queueXml = page.map(q => view === 'detail' ? `    <queue>
      <name>${esc(q.name)}</name>
      ${queueInfo(q)}
    </queue>` : listedRates(q)).join('\n');

    const next = offset + size;
    const cookie = next < matching.length ? `
  <more-cookie><rpc><show><queue><name>${esc(name)}</name><vpn-name>${esc(vpnName)}</vpn-name><${view}/><count/><num-elements>${size}</num-elements><mock-offset>${next}</mock-offset></queue></show></rpc></more-cookie>` : '';

    return `<rpc-reply>
  <rpc><show><queue><queues>
${queueXml}
  </queues></queue></show></rpc>${cookie}
  <execute-result code="ok"/>
</rpc-reply>`;
}

/** A queue's entry in a rates list. */
function listedRates(q: MockQueue): string {
    const r = queueRates(q);
    return `    <queue>
      <name>${esc(q.name)}</name>
      <info><message-vpn>${esc(q.vpn)}</message-vpn></info>
      <rates><qendpt-data-rates>
        <current-ingress-rate-per-second>${r.rx}</current-ingress-rate-per-second>
        <current-egress-rate-per-second>${r.tx}</current-egress-rate-per-second>
        <average-ingress-rate-per-minute>${r.avgRx}</average-ingress-rate-per-minute>
        <average-egress-rate-per-minute>${r.avgTx}</average-egress-rate-per-minute>
        <current-ingress-byte-rate-per-second>${r.rxBytes}</current-ingress-byte-rate-per-second>
        <current-egress-byte-rate-per-second>${r.txBytes}</current-egress-byte-rate-per-second>
        <average-ingress-byte-rate-per-minute>${r.avgRxBytes}</average-ingress-byte-rate-per-minute>
        <average-egress-byte-rate-per-minute>${r.avgTxBytes}</average-egress-byte-rate-per-minute>
      </qendpt-data-rates></rates>
    </queue>`;
}

/** `<show><queue><messages/><newest/>` — the newest-id workaround probe. */
function newestMessageId(body: string, broker: string): string {
    const q = namedQueue(body, broker);
    if (!q) return executeError(`Unknown Queue '${textOf(body, 'name') ?? ''}'`);
    const newest = q.messages.length ? q.messages[q.messages.length - 1].id : 0;

    return `<rpc-reply>
  <rpc><show><queue><queues><queue>
    <name>${esc(q.name)}</name>
    <spooled-messages><spooled-message>
      <message-id>${newest}</message-id>
    </spooled-message></spooled-messages>
  </queue></queues></queue></show></rpc>
  <execute-result code="ok"/>
</rpc-reply>`;
}

/**
 * `<show><queue><subscriptions/>` -- the subscription explorer and the Queue
 * Monitor's popup. The queues of this broker that have a subscription and whose
 * name and VPN fit the globs (`*` for the explorer, one queue's names for the
 * popup). Paged through `<more-cookie>`: page one returns half the queues and a
 * cookie, page two returns the rest with none, so the continuation path is
 * exercised; one queue is a single page.
 */
function subscriptions(body: string, broker: string): string {
    const isContinuation = body.includes('<mock-page>2</mock-page>');
    const name = unesc(textOf(body, 'name') ?? '*');
    const vpnName = unesc(textOf(body, 'vpn-name') ?? '*');
    const nameRe = globRegex(name);
    const vpnRe = globRegex(vpnName);
    const withSubs = allQueues(broker).filter(q => q.subscriptions.length > 0 && nameRe.test(q.name) && vpnRe.test(q.vpn));
    const half = Math.ceil(withSubs.length / 2);
    const page = isContinuation ? withSubs.slice(half) : withSubs.slice(0, half);

    const queueXml = page.map((q: MockQueue) => `    <queue>
      <name>${esc(q.name)}</name>
      <info><message-vpn>${esc(q.vpn)}</message-vpn></info>
      <subscriptions>
${q.subscriptions.map(t => `        <subscription><topic>${esc(t)}</topic></subscription>`).join('\n')}
      </subscriptions>
    </queue>`).join('\n');

    const cookie = isContinuation || half >= withSubs.length ? '' : `
  <more-cookie><rpc><show><queue><name>${esc(name)}</name><vpn-name>${esc(vpnName)}</vpn-name><subscriptions/><mock-page>2</mock-page></queue></show></rpc></more-cookie>`;

    return `<rpc-reply>
  <rpc><show><queue><queues>
${queueXml}
  </queues></queue></show></rpc>${cookie}
  <execute-result code="ok"/>
</rpc-reply>`;
}

/** Route a SEMP v1 POST body on a broker to the right response. */
export function handleSempV1(body: string, broker: string = DIRECT_BROKER): string {
    if (body.includes('<subscriptions/>')) return subscriptions(body, broker);
    if (body.includes('<newest/>')) return newestMessageId(body, broker);
    if (body.includes('<rates/>')) return queueList(body, broker, 'rates');
    if (body.includes('<detail/>') && body.includes('<count/>')) return queueList(body, broker, 'detail');
    if (body.includes('<detail/>')) return queueDetail(body, broker);
    return executeError('Unsupported RPC in the demo broker');
}
