import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { installMockServer, sempHost } from '../../src/mock-broker/server';
import { handleSempV1, MOCK_PAGE_MAX } from '../../src/mock-broker/server/semp-v1';
import { isShowRpc } from '../../src/mock-broker/gateway/relay';
import { allQueues, consume, fill, queueRates, spoolUsage } from '../../src/mock-broker/broker/store';
import { detailRows, parseQueueInfo, parseQueueRates } from '../../src/modules/queue-monitor/parse';
import { subscriptionRows } from '../../src/core/services/semp-subscriptions';
import { handleSempV2 } from '../../src/mock-broker/server/semp-v2';
import { seed, getQueue, listQueues } from '../../src/mock-broker/broker/store';
import { createSempDiscovery } from '../../src/core/services/semp-discovery';
import { probeDeployment } from '../../src/core/hosted';
import { resolveConnTabs } from '../../src/core/connections/conn-modes';
import {
    FAULT, MOCK_HOST, QUEUE_STATE, VPNS, resetScenario, scenario, setBrokers,
} from '../../src/mock-broker/fixtures';

/**
 * The HTTP layer is what lets the REAL semp-client, semp-discovery,
 * service-verify and hosted.ts run in the demo. These assert
 * the response shapes those unmocked parsers depend on.
 */
let realFetch: typeof window.fetch;

beforeEach(() => {
    realFetch = window.fetch;
    resetScenario();
    scenario.latencyMs = 0;
    seed();
    installMockServer({ passthrough: realFetch });
});

afterEach(() => {
    window.fetch = realFetch;
    setBrokers({});
});

const text = (r: Response) => r.text();
/** The demo broker as an absolute URL; SEMP is answered for this host only. */
const DEMO = 'https://broker.solace.com:1943';

describe('mock-broker/server — /hosted', () => {
    it('advertises a hosted, Direct-only deployment, like every Release bundle', async () => {
        const body = await (await fetch('/hosted')).json();
        expect(body).toEqual({ hosted: true, connModes: 'direct', defaultConn: 'direct' });
    });

    it('makes the REAL probe report hosted, so broker URLs take the gateway shape the demo answers', async () => {
        // There is no /hosted endpoint anywhere in a demo opened from disk.
        // Asserting through the shipping probe + tab resolver, rather than just
        // the response body, proves what the app will actually do with it.
        const info = await probeDeployment();

        expect(info.hosted).toBe(true);
        expect(resolveConnTabs(info.conn)).toEqual(['direct']);
    });

    it('never delegates /hosted to the real fetch, on any platform', async () => {
        // The demo is opened from disk, where a relative request resolves against
        // a file:// origin. /hosted is mocked outright: reaching the real fetch
        // would mean attempting a filesystem load that cannot succeed.
        let delegated = 0;
        installMockServer({
            passthrough: (() => { delegated++; return Promise.resolve(new Response('nope')); }) as typeof window.fetch,
        });

        expect((await fetch('/hosted')).ok).toBe(true);
        expect(delegated).toBe(0);
    });

    it('answers a Windows file:// URL, where the drive letter lands in the path', async () => {
        // Opened from disk on Windows, a page URL resolves to file:///C:/hosted,
        // so the pathname is '/C:/hosted'. The route must still answer it as
        // /hosted; jsdom's http:// location hides this, so fetch the file:// URL.
        const body = await (await fetch('file:///C:/hosted')).json();
        expect(body.hosted).toBe(true);
    });

    it('reports Direct-only without the interceptor', async () => {
        window.fetch = (() => Promise.reject(new Error('no gateway'))) as typeof window.fetch;

        const info = await probeDeployment();

        expect(info.hosted).toBe(false);
        expect(resolveConnTabs(info.conn)).toEqual(['direct']);
    });
});

describe('mock-broker/server — SEMP v2 discovery', () => {
    /**
     * Drive the REAL discovery generator, not a hand-rolled loop over
     * `nextPageUri`. A hand-rolled cursor loop is more permissive than the
     * shipping consumer: a *relative* nextPageUri is rejected by
     * `extractNextPath` (`new URL(uri)` with no base throws), which would
     * silently end pagination after page one. Always page through the code
     * that ships.
     */
    function discovery() {
        const baseUrl = 'https://broker.solace.com:1943';
        return createSempDiscovery({
            baseUrl,
            fetch: (path: string) => fetch(`${baseUrl}${path}`),
        } as any);
    }

    async function collect(pages: AsyncGenerator<any>): Promise<string[]> {
        const names: string[] = [];
        for await (const page of pages) {
            expect(page.ok).toBe(true);
            names.push(...page.data);
        }
        return names;
    }

    it('pages every VPN through the real discovery generator', async () => {
        const names = await collect(discovery().fetchVpns());

        expect(names).toEqual(VPNS.map(v => v.name));
        // More VPNs than the page size, so this only passes if paging worked.
        expect(names.length).toBeGreaterThan(3);
    });

    it('pages every queue of a VPN, including past the first page', async () => {
        const names = await collect(discovery().fetchQueues('vpn-prod'));

        expect(names).toEqual(listQueues('vpn-prod'));
        // Q/LOGS/AUDIT is 4th and Q/DENIED 5th — both beyond page one.
        expect(names).toContain('Q/LOGS/AUDIT');
        expect(names).toContain('Q/DENIED');
    });

    it('emits an absolute nextPageUri, as a real broker does', async () => {
        const page: any = await (await fetch(`${DEMO}/SEMP/v2/monitor/msgVpns?count=3`)).json();
        // extractNextPath parses this with no base, so a relative value throws
        // and ends pagination.
        expect(() => new URL(page.meta.paging.nextPageUri)).not.toThrow();
    });

    it('surfaces an armed SEMP fault as a real HTTP status', async () => {
        scenario.fault = FAULT.SEMP_UNAUTHORIZED;
        expect((await fetch(`${DEMO}/SEMP/v2/monitor/msgVpns`)).status).toBe(401);
        scenario.fault = FAULT.SEMP_ERROR;
        expect((await fetch(`${DEMO}/SEMP/v2/monitor/msgVpns`)).status).toBe(500);
    });
});

describe('mock-broker/server — SEMP v1 RPC', () => {
    const post = (body: string) => fetch('https://broker.solace.com/SEMP', { method: 'POST', body });

    it('reports the queue detail verify parses, reading real depth from the store', async () => {
        const q = getQueue('vpn-prod', 'Q/ORDER/NEW')!;
        const xml = await text(await post(
            '<rpc><show><queue><name>Q/ORDER/NEW</name><vpn-name>vpn-prod</vpn-name><detail/></queue></show></rpc>'));

        expect(xml).toContain('<execute-result code="ok"/>');
        expect(xml).toContain('<message-vpn>vpn-prod</message-vpn>');
        expect(xml).toContain(`<num-messages-spooled>${q.messages.length}</num-messages-spooled>`);
        expect(xml).toContain('<others-permission>Consume</others-permission>');
    });

    it('reproduces the broker bug the product works around: detail reports newest-msg-id 0', async () => {
        // If this returned the true value the two-call workaround in
        // service-verify.ts would never be exercised by the demo.
        const detail = await text(await post(
            '<rpc><show><queue><name>Q/ORDER/NEW</name><vpn-name>vpn-prod</vpn-name><detail/></queue></show></rpc>'));
        expect(detail).toContain('<newest-msg-id>0</newest-msg-id>');

        const newest = await text(await post(
            '<rpc><show><queue><name>Q/ORDER/NEW</name><vpn-name>vpn-prod</vpn-name><messages/><newest/><count/><num-elements>1</num-elements></queue></show></rpc>'));
        const real = getQueue('vpn-prod', 'Q/ORDER/NEW')!.messages.slice(-1)[0].id;
        expect(newest).toContain(`<message-id>${real}</message-id>`);
    });

    it('reports a read-only queue with the permission verify normalises', async () => {
        const xml = await text(await post(
            '<rpc><show><queue><name>Q/LOGS/AUDIT</name><vpn-name>vpn-prod</vpn-name><detail/></queue></show></rpc>'));
        expect(xml).toContain('<others-permission>Read-Only</others-permission>');
    });

    it('resolves a queue by name when the caller passes vpn-name of *', async () => {
        const xml = await text(await post(
            '<rpc><show><queue><name>payments-Q</name><vpn-name>*</vpn-name><detail/></queue></show></rpc>'));
        expect(xml).toContain('<message-vpn>vpn-finance</message-vpn>');
    });

    it('fails an unknown queue through execute-result rather than a broken shape', async () => {
        const xml = await text(await post(
            '<rpc><show><queue><name>no-such-queue</name><vpn-name>*</vpn-name><detail/></queue></show></rpc>'));
        expect(xml).toContain('code="fail"');
    });

    it('keeps the failure well-formed when the queue name holds a double quote', async () => {
        const xml = await text(await post(
            '<rpc><show><queue><name>no"such</name><vpn-name>*</vpn-name><detail/></queue></show></rpc>'));
        const doc = new DOMParser().parseFromString(xml, 'application/xml');
        expect(doc.getElementsByTagName('parsererror')).toHaveLength(0);
        expect(doc.querySelector('execute-result')?.getAttribute('reason')).toBe(`Unknown Queue 'no"such'`);
    });

    it('pages subscriptions through more-cookie', async () => {
        const first = await text(await post(
            '<rpc><show><queue><name>*</name><vpn-name>*</vpn-name><subscriptions/><count/><num-elements>100</num-elements></queue></show></rpc>'));
        expect(first).toContain('<more-cookie>');
        expect(first).toContain('<subscription><topic>');

        const second = await text(await post(
            '<rpc><show><queue><name>*</name><vpn-name>*</vpn-name><subscriptions/><mock-page>2</mock-page></queue></show></rpc>'));
        expect(second).not.toContain('<more-cookie>');
    });
});

describe('mock-broker/server — fall-through', () => {
    it('passes an unrecognised request to the passthrough its boot gave', async () => {
        let calledWith: any = null;
        installMockServer({
            passthrough: ((input: any) => {
                calledWith = input;
                return Promise.resolve(new Response('real'));
            }) as typeof window.fetch,
        });

        await fetch('https://example.com/not-ours');

        expect(calledWith).toBe('https://example.com/not-ours');
    });

    it('never calls the fetch it replaced: only the passthrough sees a miss', async () => {
        // The managed demo passes a refusal; a server that kept the original
        // fetch could still reach a network behind it.
        let replaced = 0;
        window.fetch = (() => { replaced++; return Promise.resolve(new Response('real')); }) as typeof window.fetch;
        installMockServer({ passthrough: () => Promise.reject(new TypeError('refused')) });

        await expect(fetch('https://example.com/not-ours')).rejects.toThrow('refused');
        expect(replaced).toBe(0);
    });
});

// The SDK emulator connects to the demo host only; SEMP must refuse the rest
// the same way, or a real broker typed into the form would look reachable.
describe('mock-broker/server -- the demo host only', () => {
    const v2 = '/SEMP/v2/monitor/msgVpns';

    it('reads the broker host from a hosted URL, on a served page and on file://, else from the URL', () => {
        const host = (raw: string) => sempHost(raw, new URL(raw, 'https://mock.invalid/'));
        expect(host(`https://smu.example.com/https/1943/broker.solace.com${v2}`)).toBe('broker.solace.com');
        // buildBrokerUrl on a file:// page: no page host, so a parser takes "https" for the host.
        expect(host(`http:///https/1943/broker.solace.com${v2}`)).toBe('broker.solace.com');
        expect(host(`${DEMO}${v2}`)).toBe('broker.solace.com');
        expect(host(v2)).toBe('mock.invalid');
    });

    it('answers SEMP for the demo host in every shape the app builds', async () => {
        for (const url of [`http:///https/1943/broker.solace.com${v2}`, `https://smu.example.com/https/943/broker.solace.com${v2}`, `${DEMO}${v2}`]) {
            expect((await fetch(url)).status).toBe(200);
        }
        const detail = '<rpc><show><queue><name>Q/ORDER/NEW</name><vpn-name>vpn-prod</vpn-name><detail/></queue></show></rpc>';
        expect(await text(await fetch('http:///https/1943/broker.solace.com/SEMP', { method: 'POST', body: detail })))
            .toContain('<execute-result code="ok"/>');
    });

    it('hands SEMP for any other host to the passthrough, which the demos refuse', async () => {
        const missed: string[] = [];
        installMockServer({ passthrough: ((input: any) => { missed.push(String(input)); return Promise.reject(new TypeError('refused')); }) as typeof window.fetch });
        const others = [
            `http:///https/1943/prod-broker.example.com${v2}`,
            `https://prod-broker.example.com:943${v2}`,
            `http:///https/1943/${MOCK_HOST.UNTRUSTED}${v2}`,
            v2,
        ];
        for (const url of others) await expect(fetch(url)).rejects.toThrow('refused');
        await expect(fetch('https://prod-broker.example.com/SEMP', { method: 'POST', body: '<rpc/>' })).rejects.toThrow('refused');
        expect(missed).toEqual([...others, 'https://prod-broker.example.com/SEMP']);
    });
});

describe('mock-broker/server — routes ahead of the broker', () => {
    it('answers from routes before /hosted and SEMP', async () => {
        const seen: string[] = [];
        installMockServer({
            passthrough: realFetch,
            routes: async (path) => {
                seen.push(path);
                return path === '/hosted' ? new Response('{"hosted":false}') : null;
            },
        });

        expect((await (await fetch('/hosted')).json()).hosted).toBe(false);
        // null lets the broker answer, as before.
        const page: any = await (await fetch(`${DEMO}/SEMP/v2/monitor/msgVpns`)).json();
        expect(page.data.length).toBeGreaterThan(0);
        expect(seen).toEqual(['/hosted', '/SEMP/v2/monitor/msgVpns']);
    });
});

describe('mock-broker/server — per broker', () => {
    const EAST = [
        { name: 'orders', queues: [{ name: 'orders.new', seed: 2, subscriptions: ['orders/>'], state: QUEUE_STATE.NORMAL }] },
    ];

    beforeEach(() => {
        setBrokers({ east: EAST });
        seed();
    });

    const url = (path: string) => new URL(`https://gw.invalid${path}`);

    it('lists only the named broker\'s VPNs and queues', () => {
        expect(handleSempV2(url('/SEMP/v2/monitor/msgVpns'), 'east')?.data).toEqual([{ msgVpnName: 'orders' }]);
        expect(handleSempV2(url('/SEMP/v2/monitor/msgVpns/orders/queues'), 'east')?.data).toEqual([{ queueName: 'orders.new' }]);
        // Another broker's VPN is not this broker's, whoever asks.
        expect(handleSempV2(url('/SEMP/v2/monitor/msgVpns/vpn-prod/queues'), 'east')?.data).toEqual([]);
        // Direct, the default, does not see the added broker's VPN.
        expect(handleSempV2(url('/SEMP/v2/monitor/msgVpns/orders/queues'))?.data).toEqual([]);
    });

    it('resolves v1 RPCs on the named broker only', () => {
        const detail = (name: string, vpn: string) =>
            `<rpc><show><queue><name>${name}</name><vpn-name>${vpn}</vpn-name><detail/></queue></show></rpc>`;

        expect(handleSempV1(detail('orders.new', 'orders'), 'east')).toContain('<message-vpn>orders</message-vpn>');
        expect(handleSempV1(detail('orders.new', '*'), 'east')).toContain('<message-vpn>orders</message-vpn>');
        expect(handleSempV1(detail('payments-Q', 'vpn-finance'), 'east')).toContain('code="fail"');
        expect(handleSempV1(detail('payments-Q', '*'), 'east')).toContain('code="fail"');
        expect(handleSempV1(detail('orders.new', 'orders'))).toContain('code="fail"');

        const subs = handleSempV1(
            '<rpc><show><queue><name>*</name><vpn-name>*</vpn-name><subscriptions/></queue></show></rpc>', 'east');
        expect(subs).toContain('<name>orders.new</name>');
        expect(subs).not.toContain('test-queue-1');
    });
});

describe('mock-broker/server -- SEMP v1 queue lists', () => {
    const rpc = (name: string, vpn: string, view: 'detail' | 'rates' | 'detail-probe', num = '<num-elements>100</num-elements>') =>
        `<rpc><show><queue><name>${name}</name><vpn-name>${vpn}</vpn-name>`
        + `${view === 'rates' ? '<rates/>' : '<detail/>'}${view === 'detail-probe' ? '' : '<count/>'}${num}</queue></show></rpc>`;
    const parse = (xml: string) => new DOMParser().parseFromString(xml, 'application/xml');
    const cookieOf = (xml: string) => /<more-cookie>(.*)<\/more-cookie>/.exec(xml)?.[1] ?? null;

    /** Every page of a list, following `<more-cookie>` as the product does: the cookie's RPC goes back as the next request. */
    function pagesOf(first: string, broker?: string): string[] {
        const pages = [handleSempV1(first, broker)];
        for (let cookie = cookieOf(pages[0]); cookie; cookie = cookieOf(pages[pages.length - 1])) {
            expect(isShowRpc(cookie)).toBe(true);
            pages.push(handleSempV1(cookie, broker));
        }
        return pages;
    }
    const detailOf = (pages: string[]) => pages.flatMap(p => detailRows(parse(p)));
    /** The settings every demo queue has, as a list and the popup read them. */
    const SAME_SETTINGS = {
        quotaMb: 5000, maxBinds: 1000, access: 'non-exclusive', durable: true, owner: 'demo', permission: 'Consume',
        maxMsgSize: 10_000_000, maxUnacked: 10000, deadMessageQueue: '#DEAD_MSG_QUEUE',
        respectTtl: false, maxTtl: 0, redelivery: true, maxRedelivery: 0, deliveryDelay: 0, rejectOnDiscard: true,
    };
    const keyOf = (r: { vpn: string; queue: string }) => `${r.vpn}/${r.queue}`;
    /** Every queue the store holds, keyed like a listed row. */
    const storeKeys = () => allQueues().map(q => `${q.vpn}/${q.name}`);

    it('lists every queue of the broker over two pages for a * request, with the store\'s figures', () => {
        fill('vpn-dev', 'Q/BULK', 7);
        const pages = pagesOf(rpc('*', '*', 'detail'));

        expect(pages).toHaveLength(2);
        expect(pages.map(p => parse(p).querySelectorAll('queues > queue').length)).toEqual([MOCK_PAGE_MAX, allQueues().length - MOCK_PAGE_MAX]);
        expect(cookieOf(pages[1])).toBeNull();

        const rows = detailOf(pages);
        expect(rows.map(keyOf)).toEqual(storeKeys());
        const bulk = getQueue('vpn-dev', 'Q/BULK')!;
        expect(rows.find(r => r.queue === 'Q/BULK')).toEqual({
            vpn: 'vpn-dev', queue: 'Q/BULK', msgs: bulk.messages.length, usage: spoolUsage(bulk),
            highWater: bulk.highWaterBytes, topicCount: bulk.subscriptions.length, binds: 3, ingress: true, egress: true,
            unacked: Math.min(bulk.messages.length, 30), ...SAME_SETTINGS,
        });
        expect(rows.find(r => r.queue === 'Q/ORDER/NEW')).toMatchObject({ binds: 2 });
        expect(rows.find(r => r.queue === 'test-queue-2')).toMatchObject({ binds: 0 });
    });

    it('lists the queues whose name and VPN fit the globs, matching the rest of a name literally', () => {
        const pick = (name: string, vpn: string) => detailOf(pagesOf(rpc(name, vpn, 'detail'))).map(keyOf);

        expect(pick('Q/ORDER/*', '*')).toEqual(['vpn-prod/Q/ORDER/NEW', 'vpn-prod/Q/ORDER/PROCESS', 'vpn-prod/Q/ORDER/ARCHIVE']);
        expect(pick('*-queue-*', 'default')).toEqual(['default/test-queue-1', 'default/test-queue-2']);
        expect(pick('*', 'vpn-fin*')).toEqual(['vpn-finance/payments-Q', 'vpn-finance/reports-daily']);
        expect(pick('payments-Q', 'vpn-finance')).toEqual(['vpn-finance/payments-Q']);
        // `.` and `/` are not wildcards, and the match is anchored at both ends.
        expect(pick('test-queue-.', '*')).toEqual([]);
        expect(pick('test-queue', '*')).toEqual([]);
        expect(pick('Q/BULK', 'vpn-dev')).toEqual(['vpn-dev/Q/BULK']);
    });

    it('lists everything when the request names no queue and no VPN', () => {
        const xml = handleSempV1('<rpc><show><queue><detail/><count/></queue></show></rpc>');

        expect(xml).toContain('<execute-result code="ok"/>');
        expect(parse(xml).querySelectorAll('queues > queue')).toHaveLength(MOCK_PAGE_MAX);
    });

    it('answers a match of nothing, and a VPN that is not on the broker, with an empty list and no error', () => {
        for (const xml of [handleSempV1(rpc('nothing*', '*', 'detail')), handleSempV1(rpc('*', 'no-such-vpn', 'detail')), handleSempV1(rpc('*', 'orders', 'rates'))]) {
            expect(xml).toContain('<execute-result code="ok"/>');
            expect(xml).not.toContain('code="fail"');
            expect(xml).not.toContain('<more-cookie>');
            expect(parse(xml).querySelectorAll('queues > queue')).toHaveLength(0);
        }
    });

    it('lists only the queues of the broker it is asked on', () => {
        setBrokers({ east: [{ name: 'orders', queues: [{ name: 'orders.new', seed: 2, subscriptions: [], state: QUEUE_STATE.NORMAL }] }] });
        seed();

        expect(detailOf(pagesOf(rpc('*', '*', 'detail'), 'east')).map(keyOf)).toEqual(['orders/orders.new']);
        expect(detailOf(pagesOf(rpc('*', 'orders', 'detail'), 'east')).map(keyOf)).toEqual(['orders/orders.new']);
        expect(detailOf(pagesOf(rpc('*', 'orders', 'detail'))).map(keyOf)).toEqual([]);
        expect(detailOf(pagesOf(rpc('*', 'vpn-prod', 'detail'), 'east')).map(keyOf)).toEqual([]);
        expect(detailOf(pagesOf(rpc('*', '*', 'detail'))).map(keyOf)).not.toContain('orders/orders.new');
    });

    it('pages by num-elements through the cookie, which carries the request and the offset', () => {
        const first = handleSempV1(rpc('Q/*', 'vpn-*', 'detail', '<num-elements>3</num-elements>'));
        const cookie = cookieOf(first)!;

        expect(cookie).toBe('<rpc><show><queue><name>Q/*</name><vpn-name>vpn-*</vpn-name><detail/><count/>'
            + '<num-elements>3</num-elements><mock-offset>3</mock-offset></queue></show></rpc>');
        const pages = pagesOf(rpc('Q/*', 'vpn-*', 'detail', '<num-elements>3</num-elements>'));
        expect(pages.map(p => detailRows(parse(p)).length)).toEqual([3, 3]);
        expect(detailOf(pages).map(keyOf)).toEqual(['vpn-prod/Q/ORDER/NEW', 'vpn-prod/Q/ORDER/PROCESS', 'vpn-prod/Q/ORDER/ARCHIVE',
            'vpn-prod/Q/LOGS/AUDIT', 'vpn-prod/Q/DENIED', 'vpn-dev/Q/BULK']);
    });

    it.each([
        ['missing', ''],
        ['zero', '<num-elements>0</num-elements>'],
        ['negative', '<num-elements>-4</num-elements>'],
        ['fractional', '<num-elements>2.5</num-elements>'],
        ['not a number', '<num-elements>many</num-elements>'],
        ['larger than a page may hold', '<num-elements>500</num-elements>'],
    ])('answers a page of the mock maximum when num-elements is %s', (_what, num) => {
        const xml = handleSempV1(rpc('*', '*', 'detail', num));

        expect(parse(xml).querySelectorAll('queues > queue')).toHaveLength(MOCK_PAGE_MAX);
        expect(cookieOf(xml)).toContain(`<num-elements>${MOCK_PAGE_MAX}</num-elements>`);
    });

    it('keeps a name that needs XML escaping whole through the cookie', () => {
        const queues = Array.from({ length: 10 }, (_, i) => ({ name: `r&d<${i}>`, seed: 1, subscriptions: [], state: QUEUE_STATE.NORMAL }));
        setBrokers({ east: [{ name: 'lab', queues }] });
        seed();

        const pages = pagesOf(rpc('r&amp;d&lt;*', '*', 'detail'), 'east');

        expect(pages).toHaveLength(2);
        expect(cookieOf(pages[0])).toContain('<name>r&amp;d&lt;*</name>');
        expect(detailOf(pages).map(r => r.queue)).toEqual(queues.map(q => q.name));
    });

    it('maps a queue set to Publish rejected to a Down incoming flag, and a bind-denied one to a Down outgoing flag', () => {
        scenario.queueState.set('vpn-dev/dev-scratch', QUEUE_STATE.PUBLISH_REJECTED);
        const rows = detailOf(pagesOf(rpc('*', '*', 'detail')));
        const flags = (queue: string) => rows.filter(r => r.queue === queue).map(r => [r.ingress, r.egress]);

        expect(flags('dev-scratch')).toEqual([[false, true]]);
        expect(flags('Q/DENIED')).toEqual([[true, false]]);
        expect(flags('Q/BULK')).toEqual([[true, true]]);
    });

    it('lists the rates the store holds, in whole numbers, for the same queues the detail list names', () => {
        vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-01-01T00:00:00Z') });
        try {
            fill('vpn-dev', 'Q/BULK', 120);
            consume('vpn-dev', 'Q/BULK', 60);
            const pages = pagesOf(rpc('*', '*', 'rates'));
            const keys = pages.flatMap(p => [...parse(p).querySelectorAll('queues > queue')]
                .map(n => `${n.querySelector('info > message-vpn')!.textContent}/${n.querySelector('name')!.textContent}`));
            const ratesOf = (vpn: string, queue: string) => pages.map(p => parseQueueRates(parse(p), vpn, queue)).find(r => r !== null);

            expect(pages).toHaveLength(2);
            expect(keys).toEqual(storeKeys());
            expect(ratesOf('vpn-dev', 'Q/BULK')).toEqual(queueRates(getQueue('vpn-dev', 'Q/BULK')!));
            expect(ratesOf('vpn-dev', 'Q/BULK')).toMatchObject({ rx: 120, tx: 60, avgRx: 2, avgTx: 1 });
            expect(ratesOf('default', 'test-queue-1')).toMatchObject({ rx: 0, tx: 0, avgRx: 0, avgTx: 0 });
        } finally {
            vi.useRealTimers();
        }
    });

    describe('one queue, for the Queue Monitor popup', () => {
        const infoOf = (vpn: string, queue: string) => parseQueueInfo(parse(handleSempV1(rpc(queue, vpn, 'detail'))), vpn, queue);
        const subsRpc = (name: string, vpn: string) =>
            `<rpc><show><queue><name>${name}</name><vpn-name>${vpn}</vpn-name><subscriptions/><count/><num-elements>100</num-elements></queue></show></rpc>`;

        it('answers the detail request of a queue with the figures, the settings and the alerts', () => {
            fill('vpn-dev', 'Q/BULK', 7);
            const bulk = getQueue('vpn-dev', 'Q/BULK')!;

            expect(infoOf('vpn-dev', 'Q/BULK')).toEqual({
                vpn: 'vpn-dev', queue: 'Q/BULK',
                msgs: bulk.messages.length, usage: spoolUsage(bulk), highWater: bulk.highWaterBytes,
                binds: 3, ingress: true, egress: true,
                unacked: Math.min(bulk.messages.length, 30), topicCount: 1, ...SAME_SETTINGS,
                consumers: [0, 1, 2].map(i => ({
                    name: `demo-client-${i + 1}`, state: 'Active-Consumer', connectTime: expect.stringMatching(/^2023-11-14 22:1\d:\d\d UTC$/),
                    connectSeconds: 1_700_000_000 + i * 60, flowId: 100 + i, windowSize: 255,
                })),
                spoolAlert: { set: 25, clear: 18 }, bindAlert: { set: 80, clear: 60 },
            });
        });

        it('lists no consumer and no unacknowledged message for a queue with no bind', () => {
            expect(infoOf('default', 'test-queue-2')).toMatchObject({ binds: 0, consumers: [], unacked: 0 });
        });

        it('counts as many consumers as the bind count, and as many topics as the subscriptions reply lists', () => {
            for (const q of allQueues()) {
                const info = infoOf(q.vpn, q.name)!;
                const topics = subscriptionRows(parse(handleSempV1(subsRpc(q.name, q.vpn)))).filter(r => r.queue === q.name && r.vpn === q.vpn);
                expect(info.consumers).toHaveLength(info.binds!);
                expect(info.topicCount).toBe(topics.length);
            }
        });

        it('answers the same detail to the request without a count, the verify probe', () => {
            const probe = parseQueueInfo(parse(handleSempV1(rpc('Q/BULK', 'vpn-dev', 'detail-probe'))), 'vpn-dev', 'Q/BULK');
            expect(probe).toEqual(infoOf('vpn-dev', 'Q/BULK'));
        });

        it('answers an empty list for a queue that is not there', () => {
            expect(infoOf('vpn-dev', 'no-such-queue')).toBeNull();
        });

        it('answers the rates request of a queue with that queue only', () => {
            const xml = handleSempV1(rpc('Q/BULK', 'vpn-dev', 'rates'));

            expect(parse(xml).querySelectorAll('queues > queue')).toHaveLength(1);
            expect(parseQueueRates(parse(xml), 'vpn-dev', 'Q/BULK')).toEqual(queueRates(getQueue('vpn-dev', 'Q/BULK')!));
            expect(parseQueueRates(parse(handleSempV1(rpc('no-such-queue', 'vpn-dev', 'rates'))), 'vpn-dev', 'no-such-queue')).toBeNull();
        });

        it('answers the subscriptions request of a queue with that queue\'s topics in one page', () => {
            const xml = handleSempV1(subsRpc('Q/ORDER/NEW', 'vpn-prod'));

            expect(subscriptionRows(parse(xml))).toEqual([{ vpn: 'vpn-prod', queue: 'Q/ORDER/NEW', topic: 'orders/new/>' }]);
            expect(xml).not.toContain('<more-cookie>');
        });

        it('answers an empty list for a subscriptions request of a queue with none, or that is not there', () => {
            for (const xml of [handleSempV1(subsRpc('Q/ORDER/ARCHIVE', 'vpn-prod')), handleSempV1(subsRpc('no-such-queue', 'vpn-prod'))]) {
                expect(subscriptionRows(parse(xml))).toEqual([]);
                expect(xml).toContain('<execute-result code="ok"/>');
                expect(xml).not.toContain('<more-cookie>');
            }
        });

        it('keeps a name that needs XML escaping whole in the subscriptions request', () => {
            setBrokers({ east: [{ name: 'lab', queues: [{ name: 'r&d<1>', seed: 1, subscriptions: ['lab/>'], state: QUEUE_STATE.NORMAL }] }] });
            seed();

            const xml = handleSempV1(subsRpc('r&amp;d&lt;1&gt;', 'lab'), 'east');

            expect(subscriptionRows(parse(xml))).toEqual([{ vpn: 'lab', queue: 'r&d<1>', topic: 'lab/>' }]);
        });

        it('still pages the subscriptions of every queue over two pages for a * request', () => {
            const first = handleSempV1(subsRpc('*', '*'));
            const cookie = cookieOf(first)!;

            expect(cookie).toContain('<name>*</name><vpn-name>*</vpn-name><subscriptions/><mock-page>2</mock-page>');
            const rows = [...subscriptionRows(parse(first)), ...subscriptionRows(parse(handleSempV1(cookie)))];
            expect(new Set(rows.map(r => `${r.vpn}/${r.queue}`))).toEqual(new Set(allQueues().filter(q => q.subscriptions.length > 0).map(q => `${q.vpn}/${q.name}`)));
        });
    });

    it('still answers the verify probe with one queue, the same figures and an execute error for an unknown one', () => {
        const probe = handleSempV1(rpc('Q/BULK', 'vpn-dev', 'detail-probe'));
        const listed = detailOf(pagesOf(rpc('Q/BULK', 'vpn-dev', 'detail')));

        expect(parse(probe).querySelectorAll('queues > queue')).toHaveLength(1);
        expect(probe).not.toContain('<more-cookie>');
        expect(probe).toContain('<others-permission>Consume</others-permission>');
        expect(detailRows(parse(probe))).toEqual(listed);
        expect(handleSempV1(rpc('no-such-queue', 'vpn-dev', 'detail-probe'))).toContain('code="fail"');
        expect(handleSempV1(rpc('Q/*', 'vpn-dev', 'detail-probe'))).toContain('code="fail"');
    });
});
