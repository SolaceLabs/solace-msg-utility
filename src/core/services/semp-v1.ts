import type { SempContext } from '../connections/types';
import { PAGE_DELAY_MS } from './semp-discovery';
import { sempErrorText, sempFailureText } from './semp-errors';

/** The parsed reply of one SEMP v1 RPC. */
export type SempV1Reply =
    | { ok: true; doc: XMLDocument; nextBody: string | null }
    | { ok: false; error: string };

/** One page from `fetchSempV1Pages`; the first error ends the stream. */
export type SempV1Page = { ok: true; doc: XMLDocument } | { ok: false; error: string };

/**
 * Check one SEMP v1 reply and find its continuation.
 *
 * Defensive about broker quirks:
 *  - `<execute-result>` with a non-`ok` code -> returns the broker's reason.
 *  - DOMParser embeds errors as `<parsererror>` rather than throwing.
 *
 * `nextBody` is the **inner** content of `<more-cookie>` -- the `<rpc>...</rpc>`
 * element the broker echoed back as a continuation cursor -- or null when the
 * broker has no more pages. Callers POST it verbatim as the next page request.
 */
export function parseSempV1Reply(xml: string): SempV1Reply {
    // parseFromString does not throw for 'text/xml'; malformed input becomes a
    // <parsererror> document, checked next.
    const doc = new DOMParser().parseFromString(xml, 'text/xml');
    if (doc.querySelector('parsererror')) {
        return { ok: false, error: 'SEMP v1 parse error: malformed XML response.' };
    }

    const execResult = doc.querySelector('rpc-reply > execute-result');
    if (execResult && execResult.getAttribute('code') !== 'ok') {
        const reason = execResult.getAttribute('reason') ?? execResult.getAttribute('code') ?? 'error';
        return { ok: false, error: `SEMP v1 execute failed: ${reason}` };
    }

    // XMLSerializer rather than `.innerHTML`: innerHTML on XML nodes is not
    // portable across browser engines (jsdom included).
    const cookieRpc = doc.querySelector('rpc-reply > more-cookie > rpc');
    const nextBody = cookieRpc ? new XMLSerializer().serializeToString(cookieRpc) : null;
    return { ok: true, doc, nextBody };
}

/**
 * Pure SEMP v1 paging loop.
 *
 * An async generator that POSTs `body` (an `<rpc>` XML request) to `/SEMP`
 * through the supplied SempContext, yields each checked reply document, follows
 * the `<more-cookie>` continuation until the broker stops returning one, and
 * waits `PAGE_DELAY_MS` before every page after the first. The first error
 * (HTTP failure, a failed reply, a thrown fetch) is yielded as the last page.
 * `defaultError` is what a failure says before its detail. With a `signal`,
 * every POST carries it.
 *
 * Scoped to a specific broker via the SempContext and knows nothing of
 * AppContext: the caller gates connection state and reads the rows from each
 * document.
 */
export async function* fetchSempV1Pages(
    sempCtx: SempContext,
    body: string,
    defaultError: string,
    signal?: AbortSignal,
): AsyncGenerator<SempV1Page> {
    let next: string | null = body;
    let pageNum = 0;
    while (next) {
        if (pageNum > 0) {
            await new Promise(r => setTimeout(r, PAGE_DELAY_MS));
        }
        try {
            const init: RequestInit = {
                method: 'POST',
                headers: { 'Content-Type': 'application/xml' },
                body: next,
            };
            if (signal) init.signal = signal;
            const res = await sempCtx.fetch('/SEMP', init);
            if (!res.ok) {
                yield { ok: false, error: await sempErrorText(res, defaultError) };
                return;
            }
            const reply = parseSempV1Reply(await res.text());
            if (!reply.ok) {
                yield { ok: false, error: reply.error };
                return;
            }
            yield { ok: true, doc: reply.doc };
            next = reply.nextBody;
        } catch (e: unknown) {
            yield { ok: false, error: sempFailureText(e, defaultError) };
            return;
        }
        pageNum++;
    }
}
