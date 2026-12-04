import { unfilteredPrimarySempContext } from '../../core/services/sempContext';
import { queueSourceFrom } from '../../core/services/queue-source';
import { visibleQueueRows } from '../../core/managed-semp-filter';
import { fetchSempV1Pages } from '../../core/services/semp-v1';
import { PAGE_DELAY_MS } from '../../core/services/semp-discovery';
import { escapeXml, queueFilterProblem } from '../../core/utils';
import type { AppContext } from '../../core/types';
import type { SempContext } from '../../core/connections/types';
import { subscriptionRows, subscriptionsRpc } from '../../core/services/semp-subscriptions';
import { detailRows, NO_RATES, parseQueueInfo, parseQueueRates, type QueueDetail, type QueueRow } from './parse';

export type TargetResult = { ok: true; rows: QueueRow[] } | { ok: false; error: string };
/** One queue's detail read: the queue, no such queue (deleted, or not the session's to see), or why the read failed. */
export type DetailResult =
    | { kind: 'found'; detail: QueueDetail }
    | { kind: 'missing' }
    | { kind: 'error'; error: string };
export type TopicsResult = { ok: true; topics: string[] } | { ok: false; error: string };
export type VpnList = { ok: true; vpns: string[] } | { ok: false; error: string };

/** The VPN a poll asks for when it wants every VPN in one request. */
export const ALL_VPNS = '*';

/** Page size used for the first request; the broker keeps it for the `<more-cookie>` pages. */
export const PAGE_SIZE = 100;

/** The name pattern sent to the broker: blank is every queue, text without `*` is a substring, text with `*` is taken as typed. */
export function nameGlob(text: string): string {
    const trimmed = text.trim();
    if (!trimmed) return '*';
    return trimmed.includes('*') ? trimmed : `*${trimmed}*`;
}

/**
 * What one poll asks for. With no managed session and every listed VPN
 * selected (and at least one listed), a single `*` request covers them all;
 * otherwise each selected VPN is asked for by name, in `listed` order. A
 * managed session never asks for `*`: the broker would answer with VPNs the
 * user is not provisioned for.
 */
export function pollTargets(listed: readonly string[], selected: ReadonlySet<string>, managed: boolean): string[] {
    const chosen = listed.filter(v => selected.has(v));
    if (!managed && listed.length > 0 && chosen.length === listed.length) return [ALL_VPNS];
    return chosen;
}

function queueRpc(name: string, vpn: string, view: '<detail/>' | '<rates/>'): string {
    return `<rpc><show><queue><name>${name}</name><vpn-name>${vpn}</vpn-name>${view}`
        + `<count/><num-elements>${PAGE_SIZE}</num-elements></queue></show></rpc>`;
}

/** Every row of every page of one RPC, or the first failed page's error. */
async function readPages<T>(
    sempCtx: SempContext,
    body: string,
    defaultError: string,
    read: (doc: XMLDocument) => T[],
    signal: AbortSignal,
): Promise<{ ok: true; rows: T[] } | { ok: false; error: string }> {
    const rows: T[] = [];
    for await (const page of fetchSempV1Pages(sempCtx, body, defaultError, signal)) {
        if (!page.ok) return { ok: false, error: page.error };
        rows.push(...read(page.doc));
    }
    return { ok: true, rows };
}

/** The name or VPN of one queue as the gate takes it: text it refuses is returned as the reason. */
function queueNameProblem(vpn: string, queue: string): string | null {
    return queueFilterProblem(vpn) ?? queueFilterProblem(queue);
}

/**
 * Queue-monitor SEMP service.
 *
 * `listVpns` reads the VPNs the session may poll: live discovery in a Direct
 * session, the provisioned set (no SEMP call) in a managed one.
 *
 * `pollTarget` reads the queues of one VPN (or `*` for all) whose name fits
 * `nameFilter`: a `show queue ... detail` RPC, one row per queue. The paging
 * loop is `fetchSempV1Pages`. The name filter is checked here with `queueFilterProblem`
 * before it is written into the RPC, so no caller can send text the gate
 * refuses. In a managed session the rows the user may not see are dropped
 * (`visibleQueueRows`); the RPC still asks the broker for the VPN or name the
 * caller chose, so this is a guardrail in the app, not a boundary the gateway
 * enforces.
 *
 * `readQueue` reads one queue for its popup: the `detail` RPC (figures,
 * settings, consumers), then, after the usual pause, the `rates` RPC. The
 * reply to a name may list several queues, so the entry whose name and VPN
 * equal the asked ones is taken; none means `missing`. A signal aborted
 * during the pause ends the read there, with no `rates` request. `readTopics`
 * reads that queue's topic subscriptions, every page, sorted. Both check the two names
 * with `queueFilterProblem` and keep to what a managed session may see, as
 * `pollTarget` does, and both honour the signal.
 */
export function createService(ctx: AppContext) {
    async function listVpns(signal: AbortSignal): Promise<VpnList> {
        const source = queueSourceFrom(ctx, 'browse');
        if (!source) return { ok: false, error: 'SEMP Not Connected' };
        const vpns: string[] = [];
        for await (const page of source.listVpns(signal)) {
            if (!page.ok) return { ok: false, error: page.error };
            vpns.push(...page.data);
        }
        return { ok: true, vpns };
    }

    async function pollTarget(vpn: string, nameFilter: string, signal: AbortSignal): Promise<TargetResult> {
        const problem = queueFilterProblem(nameFilter);
        if (problem) return { ok: false, error: problem };
        const sempCtx = unfilteredPrimarySempContext(ctx);
        if (!sempCtx) return { ok: false, error: 'SEMP Not Connected' };

        const name = escapeXml(nameGlob(nameFilter));
        const target = escapeXml(vpn);
        const stats = await readPages(sempCtx, queueRpc(name, target, '<detail/>'), 'Error fetching queues', detailRows, signal);
        if (!stats.ok) return stats;
        return { ok: true, rows: visibleQueueRows(ctx.appState.managed, stats.rows) };
    }

    async function readQueue(vpn: string, queue: string, signal: AbortSignal): Promise<DetailResult> {
        const problem = queueNameProblem(vpn, queue);
        if (problem) return { kind: 'error', error: problem };
        const sempCtx = unfilteredPrimarySempContext(ctx);
        if (!sempCtx) return { kind: 'error', error: 'SEMP Not Connected' };
        if (visibleQueueRows(ctx.appState.managed, [{ vpn, queue }]).length === 0) return { kind: 'missing' };

        const name = escapeXml(queue);
        const target = escapeXml(vpn);
        const info = await readPages(sempCtx, queueRpc(name, target, '<detail/>'), 'Error fetching the queue', doc => {
            const found = parseQueueInfo(doc, vpn, queue);
            return found ? [found] : [];
        }, signal);
        if (!info.ok) return { kind: 'error', error: info.error };
        if (info.rows.length === 0) return { kind: 'missing' };

        await new Promise(r => setTimeout(r, PAGE_DELAY_MS));
        if (signal.aborted) return { kind: 'error', error: 'Aborted' };
        const rates = await readPages(sempCtx, queueRpc(name, target, '<rates/>'), 'Error fetching queue rates', doc => {
            const found = parseQueueRates(doc, vpn, queue);
            return found ? [found] : [];
        }, signal);
        if (!rates.ok) return { kind: 'error', error: rates.error };
        return { kind: 'found', detail: { ...info.rows[0], ...(rates.rows[0] ?? NO_RATES) } };
    }

    async function readTopics(vpn: string, queue: string, signal: AbortSignal): Promise<TopicsResult> {
        const problem = queueNameProblem(vpn, queue);
        if (problem) return { ok: false, error: problem };
        const sempCtx = unfilteredPrimarySempContext(ctx);
        if (!sempCtx) return { ok: false, error: 'SEMP Not Connected' };
        if (visibleQueueRows(ctx.appState.managed, [{ vpn, queue }]).length === 0) return { ok: true, topics: [] };

        const read = await readPages(sempCtx, subscriptionsRpc(queue, vpn), 'Error fetching subscriptions', doc =>
            subscriptionRows(doc).filter(row => row.vpn === vpn && row.queue === queue), signal);
        if (!read.ok) return read;
        return { ok: true, topics: read.rows.map(row => row.topic).sort((a, b) => a.localeCompare(b)) };
    }

    return { listVpns, pollTarget, readQueue, readTopics };
}
