import { unfilteredPrimarySempContext } from '../../core/services/sempContext';
import { visibleQueueRows } from '../../core/managed-semp-filter';
import { fetchSempV1Pages } from '../../core/services/semp-v1';
import type { AppContext } from '../../core/types';
import { subscriptionRows, subscriptionsRpc, type SubscriptionRow } from '../../core/services/semp-subscriptions';

export type { SubscriptionRow };

/** Yielded page from `fetchAllSubscriptions`. Mirrors `FetchPage` from semp-discovery. */
export type SubFetchPage =
    | { ok: true; data: SubscriptionRow[] }
    | { ok: false; error: string };

/** What a failed page says before its detail (HTTP status, gateway code, timeout). */
const FETCH_ERROR = 'Error fetching subscriptions';

const INITIAL_BODY = subscriptionsRpc('*', '*');

/**
 * Queue-subscription-explorer SEMP v1 service.
 *
 * `fetchAllSubscriptions()` is an async generator that yields parsed
 * `SubscriptionRow[]` per page. The paging loop -- the POST, the reply checks,
 * the `<more-cookie>` continuation and the `PAGE_DELAY_MS` pause between pages
 * -- is `fetchSempV1Pages` in `src/core/services/semp-v1.ts`; this service
 * supplies the RPC and reads the rows of each page.
 *
 * In a Provisioned session each page keeps only the rows the user may see
 * (`visibleQueueRows`: a provisioned VPN and a visible queue). The RPC itself
 * still asks for every VPN, so the broker's whole subscription list reaches
 * the browser and is filtered here -- a guardrail in the app, like the queue
 * lists, not a boundary the gateway enforces.
 *
 * Mirrors the contract of `createSempDiscovery` (yields `{ ok, data | error }`),
 * including the SEMP-not-connected guard that yields a single error page
 * before any network call so callers can render a sensible error without
 * differentiating connection-state from per-request errors.
 */
export function createService(ctx: AppContext) {
    async function* fetchAllSubscriptions(): AsyncGenerator<SubFetchPage> {
        const sempCtx = unfilteredPrimarySempContext(ctx);
        if (!sempCtx) {
            yield { ok: false, error: 'SEMP Not Connected' };
            return;
        }

        for await (const page of fetchSempV1Pages(sempCtx, INITIAL_BODY, FETCH_ERROR)) {
            if (!page.ok) {
                yield { ok: false, error: page.error };
                return;
            }
            yield { ok: true, data: visibleQueueRows(ctx.appState.managed, subscriptionRows(page.doc)) };
        }
    }

    return { fetchAllSubscriptions };
}
