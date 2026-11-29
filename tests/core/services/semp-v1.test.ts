import { describe, it, expect, vi } from 'vitest';
import { fetchSempV1Pages, parseSempV1Reply } from '../../../src/core/services/semp-v1';
import { PAGE_DELAY_MS } from '../../../src/core/services/semp-discovery';
import type { SempContext } from '../../../src/core/connections/types';

/**
 * Pure tests: the loop takes a SempContext whose `fetch` is stubbed, so the
 * assertions match the path and options the loop feeds in. The reply checks
 * need DOMParser, which the suite's jsdom environment provides.
 */

const PAGE_WITH_COOKIE = `<rpc-reply semp-version="soltr/10_25_0VMR">
  <rpc><show><queue><queues><queue><name>q1</name></queue></queues></queue></show></rpc>
  <more-cookie>
    <rpc semp-version="soltr/10_25_0VMR">
      <show><queue><name>*</name><num-elements>70</num-elements></queue></show>
    </rpc>
  </more-cookie>
  <execute-result code="ok"/>
</rpc-reply>`;

const LAST_PAGE = `<rpc-reply>
  <rpc><show><queue><queues><queue><name>q2</name></queue></queues></queue></show></rpc>
  <execute-result code="ok"/>
</rpc-reply>`;

function textRes(text: string): Response {
    return { ok: true, statusText: 'OK', text: async () => text } as unknown as Response;
}

function makeSempCtx(...replies: Array<Response | Error>): SempContext {
    const fetch = vi.fn();
    for (const r of replies) {
        if (r instanceof Error) fetch.mockRejectedValueOnce(r);
        else fetch.mockResolvedValueOnce(r);
    }
    return { fetch, baseUrl: 'http://broker:8080' };
}

async function allPages<T>(gen: AsyncGenerator<T>): Promise<T[]> {
    const pages: T[] = [];
    for await (const p of gen) pages.push(p);
    return pages;
}

function queueNames(doc: XMLDocument): string[] {
    return Array.from(doc.querySelectorAll('rpc-reply > rpc > show > queue > queues > queue > name'))
        .map(n => n.textContent ?? '');
}

describe('core/services/semp-v1', () => {
    describe('parseSempV1Reply()', () => {
        it('returns the document and no next body for a last page', () => {
            const r = parseSempV1Reply(LAST_PAGE);
            expect(r.ok).toBe(true);
            if (!r.ok) return;
            expect(queueNames(r.doc)).toEqual(['q2']);
            expect(r.nextBody).toBeNull();
        });

        it('returns the more-cookie inner <rpc> as the next body, ready to POST as-is', () => {
            const r = parseSempV1Reply(PAGE_WITH_COOKIE);
            expect(r.ok).toBe(true);
            if (!r.ok) return;
            expect(queueNames(r.doc)).toEqual(['q1']);
            expect(r.nextBody).not.toBeNull();
            expect(r.nextBody!.startsWith('<rpc')).toBe(true);
            expect(r.nextBody).toContain('<num-elements>70</num-elements>');
            // The serialised body is itself a well-formed request.
            expect(parseSempV1Reply(r.nextBody!).ok).toBe(true);
        });

        it('returns an error when execute-result code != ok, naming the reason', () => {
            const r = parseSempV1Reply(
                `<rpc-reply><execute-result code="fail" reason="Permission denied"/></rpc-reply>`
            );
            expect(r).toEqual({ ok: false, error: 'SEMP v1 execute failed: Permission denied' });
        });

        it('names the code when <execute-result/> carries a code and no reason', () => {
            const r = parseSempV1Reply(`<rpc-reply><execute-result code="fail"/></rpc-reply>`);
            expect(r).toEqual({ ok: false, error: 'SEMP v1 execute failed: fail' });
        });

        it('falls back to "error" when <execute-result/> has neither reason nor code', () => {
            // Defensive parse -- broker quirk where execute-result has no
            // attributes. Without the `?? 'error'` tail of the fallback chain
            // the error message would render the misleading literal "null".
            const r = parseSempV1Reply(`<rpc-reply><rpc/><execute-result/></rpc-reply>`);
            expect(r).toEqual({ ok: false, error: 'SEMP v1 execute failed: error' });
        });

        it('returns an error for malformed XML', () => {
            const r = parseSempV1Reply('<not-xml<<<');
            expect(r).toEqual({ ok: false, error: 'SEMP v1 parse error: malformed XML response.' });
        });
    });

    describe('fetchSempV1Pages()', () => {
        it('yields one page for a reply without a cookie and stops', async () => {
            const sempCtx = makeSempCtx(textRes(LAST_PAGE));

            const pages = await allPages(fetchSempV1Pages(sempCtx, '<rpc>first</rpc>', 'Error fetching things'));

            expect(pages).toHaveLength(1);
            const page = pages[0];
            expect(page.ok).toBe(true);
            if (page.ok) expect(queueNames(page.doc)).toEqual(['q2']);
            expect(sempCtx.fetch).toHaveBeenCalledTimes(1);
        });

        it('posts exactly method, headers and body to /SEMP when no signal is given', async () => {
            const sempCtx = makeSempCtx(textRes(LAST_PAGE));

            await allPages(fetchSempV1Pages(sempCtx, '<rpc>first</rpc>', 'Error fetching things'));

            expect(sempCtx.fetch).toHaveBeenCalledWith('/SEMP', {
                method: 'POST',
                headers: { 'Content-Type': 'application/xml' },
                body: '<rpc>first</rpc>',
            });
        });

        it('follows <more-cookie>, posting its rpc and pausing PAGE_DELAY_MS before the second page', async () => {
            vi.useFakeTimers();
            try {
                const sempCtx = makeSempCtx(textRes(PAGE_WITH_COOKIE), textRes(LAST_PAGE));
                const gen = fetchSempV1Pages(sempCtx, '<rpc>first</rpc>', 'Error fetching things');

                // Page 1 is fetched immediately.
                const p1 = await gen.next();
                expect(p1.value.ok).toBe(true);
                expect(sempCtx.fetch).toHaveBeenCalledTimes(1);

                // Page 2 waits for the delay.
                const p2Promise = gen.next();
                await vi.advanceTimersByTimeAsync(PAGE_DELAY_MS - 1);
                expect(sempCtx.fetch).toHaveBeenCalledTimes(1);
                await vi.advanceTimersByTimeAsync(1);
                const p2 = await p2Promise;
                expect(p2.value.ok).toBe(true);
                if (p2.value.ok) expect(queueNames(p2.value.doc)).toEqual(['q2']);
                expect(sempCtx.fetch).toHaveBeenCalledTimes(2);

                const calls = (sempCtx.fetch as ReturnType<typeof vi.fn>).mock.calls;
                expect(calls[0][1].body).toBe('<rpc>first</rpc>');
                expect(calls[1][1].body.startsWith('<rpc')).toBe(true);
                expect(calls[1][1].body).toContain('<num-elements>70</num-elements>');

                expect((await gen.next()).done).toBe(true);
            } finally {
                vi.useRealTimers();
            }
        });

        it('ends the stream on a non-ok HTTP response, naming the status', async () => {
            const sempCtx = makeSempCtx({ ok: false, status: 500, statusText: 'Server Error' } as unknown as Response);

            const pages = await allPages(fetchSempV1Pages(sempCtx, '<rpc/>', 'Error fetching things'));

            expect(pages).toEqual([{ ok: false, error: 'Error fetching things (HTTP 500 Server Error)' }]);
            expect(sempCtx.fetch).toHaveBeenCalledTimes(1);
        });

        it('ends the stream on a failed reply without asking for another page', async () => {
            const sempCtx = makeSempCtx(
                textRes(`<rpc-reply><execute-result code="fail" reason="bad request"/></rpc-reply>`),
                textRes(LAST_PAGE),
            );

            const pages = await allPages(fetchSempV1Pages(sempCtx, '<rpc/>', 'Error fetching things'));

            expect(pages).toEqual([{ ok: false, error: 'SEMP v1 execute failed: bad request' }]);
            expect(sempCtx.fetch).toHaveBeenCalledTimes(1);
        });

        it('ends the stream on a thrown fetch, with the failure text', async () => {
            const sempCtx = makeSempCtx(new Error('connection reset'));

            const pages = await allPages(fetchSempV1Pages(sempCtx, '<rpc/>', 'Error fetching things'));

            expect(pages).toEqual([{ ok: false, error: 'connection reset' }]);
        });

        it('falls back to the default error when the thrown value has no message', async () => {
            const sempCtx = { fetch: vi.fn().mockRejectedValueOnce({}), baseUrl: 'http://broker:8080' };

            const pages = await allPages(fetchSempV1Pages(sempCtx, '<rpc/>', 'Error fetching things'));

            expect(pages).toEqual([{ ok: false, error: 'Error fetching things' }]);
        });

        it('carries the signal on every POST when one is given', async () => {
            vi.useFakeTimers();
            try {
                const sempCtx = makeSempCtx(textRes(PAGE_WITH_COOKIE), textRes(LAST_PAGE));
                const controller = new AbortController();

                const done = allPages(fetchSempV1Pages(sempCtx, '<rpc>first</rpc>', 'Error fetching things', controller.signal));
                await vi.advanceTimersByTimeAsync(PAGE_DELAY_MS);
                const pages = await done;

                expect(pages).toHaveLength(2);
                const calls = (sempCtx.fetch as ReturnType<typeof vi.fn>).mock.calls;
                expect(calls).toHaveLength(2);
                for (const [, init] of calls) expect(init.signal).toBe(controller.signal);
            } finally {
                vi.useRealTimers();
            }
        });
    });
});
