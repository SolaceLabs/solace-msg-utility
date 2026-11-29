/**
 * The SEMP v1 `<show><queue><subscriptions/>` RPC: the request and the rows of
 * a reply. Shared by the Queue Subscription Explorer and the Queue Monitor.
 * The reply checks and the `<more-cookie>` paging live in `semp-v1.ts`; this
 * file builds the request and reads the rows of a checked page.
 */
import { escapeXml } from '../utils';

export type SubscriptionRow = { vpn: string; queue: string; topic: string };

/** Page size used for the first request. The broker keeps echoing `<more-cookie>` pages with the same chunking, so this only governs the first one. */
export const SUBSCRIPTIONS_PAGE_SIZE = 100;

/**
 * The request for the subscriptions of the queues whose name and Message VPN
 * fit the two patterns (`*` is the wildcard). Both are written as XML text; the
 * caller still checks them with its own gate first.
 */
export function subscriptionsRpc(name: string, vpn: string): string {
    return `<rpc><show><queue><name>${escapeXml(name)}</name><vpn-name>${escapeXml(vpn)}</vpn-name>`
        + `<subscriptions/><count/><num-elements>${SUBSCRIPTIONS_PAGE_SIZE}</num-elements></queue></show></rpc>`;
}

/**
 * Read the subscription rows of one checked SEMP v1 reply document.
 * Yields one row per (queue, topic) pair. Queues with no `<subscription>`
 * children are intentionally omitted so they do not pollute the view.
 *
 * Defensive about broker quirks: queues missing `<info>` or `<message-vpn>`
 * are skipped (vpn would be blank -- pointless to surface).
 */
export function subscriptionRows(doc: XMLDocument): SubscriptionRow[] {
    const rows: SubscriptionRow[] = [];
    const queues = doc.querySelectorAll('rpc-reply > rpc > show > queue > queues > queue');
    queues.forEach(qNode => {
        const vpn = qNode.querySelector(':scope > info > message-vpn')?.textContent?.trim();
        const name = qNode.querySelector(':scope > name')?.textContent?.trim();
        if (!vpn || !name) return;
        const subs = qNode.querySelectorAll(':scope > subscriptions > subscription > topic');
        subs.forEach(t => {
            const topic = t.textContent?.trim();
            if (topic) rows.push({ vpn, queue: name, topic });
        });
    });
    return rows;
}
