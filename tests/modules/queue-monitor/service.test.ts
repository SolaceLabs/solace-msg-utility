import { describe, it, expect, vi, afterEach } from 'vitest';
import { createService, nameGlob, pollTargets, ALL_VPNS, PAGE_SIZE } from '../../../src/modules/queue-monitor/service';
import { PAGE_DELAY_MS } from '../../../src/core/services/semp-discovery';
import { createEventBus } from '../../../src/core/event-bus';
import { queueFilterProblem } from '../../../src/core/utils';
import type { AppContext, AppState } from '../../../src/core/types';
import { completeContext } from '../../helpers/appContext';
import {
    detailReply, ratesReply, subscriptionsReply, DETAIL_FIELDS, INFO_FIELDS, INFO_EXTRA, RATE_FIELDS, makeDetail,
} from './fixtures';

function createTestContext(overrides: Partial<AppState> = {}): AppContext {
    const appState: AppState = {
        activeModuleId: null, isConnected: false, selectedVpn: null,
        solaceConnection: null,
        sempCredentials: {
            user: 'admin', pass: 'admin', baseUrl: 'https://broker:1943/SEMP/v2',
            protocol: 'https', host: 'broker', port: '1943', urlPath: '/SEMP/v2',
        },
        isSempConnected: true,
        ...overrides,
    };
    return completeContext({
        container: document.createElement('div'),
        appState,
        eventBus: createEventBus(),
        setState: vi.fn(),
        loadSelf: vi.fn(),
        sempFetch: vi.fn(),
        copyToClipboard: vi.fn(),
    });
}

function textRes(text: string): Response {
    return { ok: true, statusText: 'OK', text: async () => text } as unknown as Response;
}

function jsonRes(body: unknown): Response {
    return { ok: true, json: async () => body } as unknown as Response;
}

function failRes(status: number, statusText: string): Response {
    return { ok: false, status, statusText } as unknown as Response;
}

function fetchMock(ctx: AppContext): ReturnType<typeof vi.fn> {
    return ctx.sempFetch as unknown as ReturnType<typeof vi.fn>;
}

const COOKIE = '<rpc><show><queue><cursor/></queue></show></rpc>';

const signal = new AbortController().signal;

afterEach(() => {
    vi.useRealTimers();
});

describe('queue-monitor/service nameGlob', () => {
    it('asks for every queue when the text is blank', () => {
        expect(nameGlob('')).toBe('*');
        expect(nameGlob('   ')).toBe('*');
    });

    it('makes plain text a substring match', () => {
        expect(nameGlob('orders')).toBe('*orders*');
    });

    it('takes text holding a wildcard as typed', () => {
        expect(nameGlob('orders.*')).toBe('orders.*');
        expect(nameGlob('*dead')).toBe('*dead');
    });

    it('trims the text first', () => {
        expect(nameGlob('  orders  ')).toBe('*orders*');
        expect(nameGlob('  orders.*  ')).toBe('orders.*');
    });
});

describe('queue-monitor/service pollTargets', () => {
    const listed = ['vpn-1', 'vpn-2', 'vpn-3'];

    it('asks for every VPN in one request when all are selected and no managed session is in force', () => {
        expect(pollTargets(listed, new Set(listed), false)).toEqual([ALL_VPNS]);
    });

    it('asks for each selected VPN in listed order when only some are selected', () => {
        expect(pollTargets(listed, new Set(['vpn-3', 'vpn-1']), false)).toEqual(['vpn-1', 'vpn-3']);
    });

    it('asks for nothing when no VPN is selected', () => {
        expect(pollTargets(listed, new Set(), false)).toEqual([]);
    });

    it('names every VPN in a managed session, even when all are selected', () => {
        expect(pollTargets(listed, new Set(listed), true)).toEqual(listed);
    });

    it('asks for nothing when no VPN is listed', () => {
        expect(pollTargets([], new Set(), false)).toEqual([]);
    });
});

describe('queue-monitor/service pollTarget', () => {
    it('posts the detail RPC with the VPN and the name pattern written as XML text', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply([{ name: 'my"q', vpn: 'a&b', fields: DETAIL_FIELDS }])));

        const result = await createService(ctx).pollTarget('a&b', 'my"q', signal);

        expect(result).toMatchObject({ ok: true, rows: [{ vpn: 'a&b', queue: 'my"q', msgs: 1200, binds: 3, ingress: true, egress: false }] });
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
        const [path, init] = fetchMock(ctx).mock.calls[0];
        expect(path).toBe('/SEMP');
        expect(init.method).toBe('POST');
        expect(init.body).toBe(
            '<rpc><show><queue><name>*my&quot;q*</name><vpn-name>a&amp;b</vpn-name><detail/>'
            + `<count/><num-elements>${PAGE_SIZE}</num-elements></queue></show></rpc>`,
        );
    });

    it('asks for every queue of every VPN with `*` and a blank name', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply([])));

        const result = await createService(ctx).pollTarget(ALL_VPNS, '', signal);

        expect(result).toEqual({ ok: true, rows: [] });
        expect(fetchMock(ctx).mock.calls[0][1].body).toContain('<name>*</name><vpn-name>*</vpn-name>');
    });

    it('reads the detail only: one request, no rates', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply([{ name: 'q1', vpn: 'v', fields: DETAIL_FIELDS }])));

        const result = await createService(ctx).pollTarget('v', '', signal);

        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
        expect(fetchMock(ctx).mock.calls[0][1].body).toContain('<detail/>');
        expect(result).toMatchObject({ ok: true, rows: [{ queue: 'q1', msgs: 1200, highWater: 5242880 }] });
    });

    it('collects every page of a reply that continues with a <more-cookie>', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply([{ name: 'q1', vpn: 'v', fields: DETAIL_FIELDS }], COOKIE)))
            .mockResolvedValueOnce(textRes(detailReply([{ name: 'q2', vpn: 'v', fields: DETAIL_FIELDS }])));

        const pending = createService(ctx).pollTarget('v', '', signal);
        await vi.advanceTimersByTimeAsync(0);
        await vi.advanceTimersByTimeAsync(PAGE_DELAY_MS);
        const result = await pending;

        expect(result.ok && result.rows.map(r => r.queue)).toEqual(['q1', 'q2']);
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(2);
        expect(fetchMock(ctx).mock.calls[1][1].body).toContain('<cursor');
    });

    it('fails the target with the error of a failed detail page, and asks for no rates', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(failRes(500, 'Server Error'));

        const result = await createService(ctx).pollTarget('v', '', signal);

        expect(result).toEqual({ ok: false, error: 'Error fetching queues (HTTP 500 Server Error)' });
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
    });

    it('fails the target with the reason of a reply the broker did not execute', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes('<rpc-reply><execute-result code="fail" reason="no such vpn"/></rpc-reply>'));

        expect(await createService(ctx).pollTarget('v', '', signal)).toEqual({
            ok: false, error: 'SEMP v1 execute failed: no such vpn',
        });
    });

    it('refuses a name the filter gate rejects, and sends nothing', async () => {
        const ctx = createTestContext();

        const result = await createService(ctx).pollTarget('v', 'a<b', signal);

        expect(result).toEqual({ ok: false, error: queueFilterProblem('a<b') });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('answers "SEMP Not Connected" and sends nothing when SEMP is not connected', async () => {
        const ctx = createTestContext({ isSempConnected: false });

        const result = await createService(ctx).pollTarget('v', '', signal);

        expect(result).toEqual({ ok: false, error: 'SEMP Not Connected' });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('puts the signal on the request', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply([{ name: 'q1', vpn: 'v', fields: DETAIL_FIELDS }])));
        const mine = new AbortController();

        await createService(ctx).pollTarget('v', '', mine.signal);

        expect(fetchMock(ctx).mock.calls.map(c => c[1].signal)).toEqual([mine.signal]);
    });

    it("keeps only the signed-in user's rows in a Provisioned session: a provisioned VPN and a visible queue", async () => {
        const ctx = createTestContext({
            managed: {
                admin: false, username: 'u', broker: 'b1', vpns: ['orders'], modules: ['queue-monitor'],
                operate: [{ brokers: 'b1', msgVpns: '*', queues: 'orders.*' }], readOnly: [],
            },
        });
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply([
            { name: 'orders.new', vpn: 'orders', fields: DETAIL_FIELDS },
            { name: 'audit.x', vpn: 'orders', fields: DETAIL_FIELDS },
            { name: 'orders.new', vpn: 'payments', fields: DETAIL_FIELDS },
        ])));

        const result = await createService(ctx).pollTarget('orders', '', signal);

        // audit.x: no entitlement row's queue pattern; payments: not a provisioned VPN.
        expect(result.ok && result.rows.map(r => `${r.vpn}/${r.queue}`)).toEqual(['orders/orders.new']);
    });
});

const MANAGED: AppState['managed'] = {
    admin: false, username: 'u', broker: 'b1', vpns: ['orders'], modules: ['queue-monitor'],
    operate: [{ brokers: 'b1', msgVpns: '*', queues: 'orders.*' }], readOnly: [],
};

/** Let the first request go, then the pause before the next, and give back what the call answered. */
async function afterPause<T>(pending: Promise<T>): Promise<T> {
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(PAGE_DELAY_MS);
    return pending;
}

describe('queue-monitor/service readQueue', () => {
    const oneQueue = (name = 'orders.new', vpn = 'vpn-1') => [{ name, vpn, fields: INFO_FIELDS, extra: INFO_EXTRA }];

    it('reads the detail, then after a pause the rates, of the one queue named, and merges them', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply(oneQueue())))
            .mockResolvedValueOnce(textRes(ratesReply([{ name: 'orders.new', vpn: 'vpn-1', fields: RATE_FIELDS }])));

        const pending = createService(ctx).readQueue('vpn-1', 'orders.new', signal);
        await vi.advanceTimersByTimeAsync(0);
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(PAGE_DELAY_MS - 1);
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
        await vi.advanceTimersByTimeAsync(1);

        expect(await pending).toEqual({ kind: 'found', detail: makeDetail() });
        const bodies = fetchMock(ctx).mock.calls.map(c => c[1].body);
        expect(bodies).toEqual([
            `<rpc><show><queue><name>orders.new</name><vpn-name>vpn-1</vpn-name><detail/><count/><num-elements>${PAGE_SIZE}</num-elements></queue></show></rpc>`,
            `<rpc><show><queue><name>orders.new</name><vpn-name>vpn-1</vpn-name><rates/><count/><num-elements>${PAGE_SIZE}</num-elements></queue></show></rpc>`,
        ]);
        expect(fetchMock(ctx).mock.calls.map(c => c[0])).toEqual(['/SEMP', '/SEMP']);
    });

    it('asks for no rates when the signal is aborted during the pause between the two reads', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply(oneQueue())));
        const controller = new AbortController();

        const pending = createService(ctx).readQueue('vpn-1', 'orders.new', controller.signal);
        await vi.advanceTimersByTimeAsync(PAGE_DELAY_MS - 1);
        controller.abort();
        await vi.advanceTimersByTimeAsync(1);

        expect(await pending).toEqual({ kind: 'error', error: 'Aborted' });
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
    });

    it('writes the names into the requests as XML text', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply(oneQueue('my"q', 'my"vpn'))))
            .mockResolvedValueOnce(textRes(ratesReply([])));

        const result = await afterPause(createService(ctx).readQueue('my"vpn', 'my"q', signal));

        expect(result.kind).toBe('found');
        for (const [, init] of fetchMock(ctx).mock.calls) {
            expect(init.body).toContain('<name>my&quot;q</name><vpn-name>my&quot;vpn</vpn-name>');
        }
    });

    it('takes the entry whose name and VPN equal the asked ones when the broker lists more', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply([
                { name: 'orders.newer', vpn: 'vpn-1', fields: { ...INFO_FIELDS, 'bind-count': '99' } },
                ...oneQueue(),
            ])))
            .mockResolvedValueOnce(textRes(ratesReply([
                { name: 'orders.newer', vpn: 'vpn-1', fields: { ...RATE_FIELDS, 'current-ingress-rate-per-second': '500' } },
                { name: 'orders.new', vpn: 'vpn-1', fields: RATE_FIELDS },
            ])));

        const result = await afterPause(createService(ctx).readQueue('vpn-1', 'orders.new', signal));

        expect(result).toEqual({ kind: 'found', detail: makeDetail() });
    });

    it('gives null rates when the rates reply does not list the queue', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply(oneQueue())))
            .mockResolvedValueOnce(textRes(ratesReply([])));

        const result = await afterPause(createService(ctx).readQueue('vpn-1', 'orders.new', signal));

        expect(result).toEqual({
            kind: 'found',
            detail: makeDetail({ rx: null, tx: null, avgRx: null, avgTx: null, rxBytes: null, txBytes: null, avgRxBytes: null, avgTxBytes: null }),
        });
    });

    it('answers "missing" when the detail reply does not list the queue, and asks for no rates', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(detailReply([])));

        expect(await createService(ctx).readQueue('vpn-1', 'orders.new', signal)).toEqual({ kind: 'missing' });
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
    });

    it('answers "missing" without a request for a queue a Provisioned session may not see', async () => {
        const ctx = createTestContext({ managed: MANAGED });

        expect(await createService(ctx).readQueue('orders', 'audit.x', signal)).toEqual({ kind: 'missing' });
        expect(await createService(ctx).readQueue('payments', 'orders.new', signal)).toEqual({ kind: 'missing' });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('reads a queue a Provisioned session may see', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext({ managed: MANAGED });
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply(oneQueue('orders.new', 'orders'))))
            .mockResolvedValueOnce(textRes(ratesReply([])));

        expect((await afterPause(createService(ctx).readQueue('orders', 'orders.new', signal))).kind).toBe('found');
    });

    it('answers the error of a failed detail page, and asks for no rates', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(failRes(500, 'Server Error'));

        expect(await createService(ctx).readQueue('vpn-1', 'orders.new', signal)).toEqual({
            kind: 'error', error: 'Error fetching the queue (HTTP 500 Server Error)',
        });
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(1);
    });

    it('answers the error of a failed rates page', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply(oneQueue())))
            .mockResolvedValueOnce(failRes(503, 'Unavailable'));

        expect(await afterPause(createService(ctx).readQueue('vpn-1', 'orders.new', signal))).toEqual({
            kind: 'error', error: 'Error fetching queue rates (HTTP 503 Unavailable)',
        });
    });

    it('answers the reason of a reply the broker did not execute', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes('<rpc-reply><execute-result code="fail" reason="no such vpn"/></rpc-reply>'));

        expect(await createService(ctx).readQueue('vpn-1', 'orders.new', signal)).toEqual({
            kind: 'error', error: 'SEMP v1 execute failed: no such vpn',
        });
    });

    it.each([
        ['the queue', 'vpn-1', 'a<b'],
        ['the VPN', "v'1", 'orders.new'],
    ])('refuses %s when the filter gate rejects its name, and sends nothing', async (_what, vpn, queue) => {
        const ctx = createTestContext();

        const result = await createService(ctx).readQueue(vpn, queue, signal);

        expect(result).toEqual({ kind: 'error', error: queueFilterProblem(vpn) ?? queueFilterProblem(queue) });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('answers "SEMP Not Connected" and sends nothing when SEMP is not connected', async () => {
        const ctx = createTestContext({ isSempConnected: false });

        expect(await createService(ctx).readQueue('vpn-1', 'orders.new', signal)).toEqual({ kind: 'error', error: 'SEMP Not Connected' });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('puts the signal on both requests', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(detailReply(oneQueue())))
            .mockResolvedValueOnce(textRes(ratesReply([])));
        const mine = new AbortController();

        await afterPause(createService(ctx).readQueue('vpn-1', 'orders.new', mine.signal));

        expect(fetchMock(ctx).mock.calls.map(c => c[1].signal)).toEqual([mine.signal, mine.signal]);
    });
});

describe('queue-monitor/service readTopics', () => {
    it('posts the subscriptions RPC for the queue and answers its topics sorted, whatever else the broker lists', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(subscriptionsReply([
            { name: 'orders.newer', vpn: 'vpn-1', topics: ['other/topic'] },
            { name: 'orders.new', vpn: 'vpn-2', topics: ['other/vpn'] },
            { name: 'orders.new', vpn: 'vpn-1', topics: ['orders/new/>', 'orders/*/created', 'billing/>'] },
        ])));

        const result = await createService(ctx).readTopics('vpn-1', 'orders.new', signal);

        expect(result).toEqual({ ok: true, topics: ['billing/>', 'orders/*/created', 'orders/new/>'] });
        const [path, init] = fetchMock(ctx).mock.calls[0];
        expect(path).toBe('/SEMP');
        expect(init.body).toBe(
            '<rpc><show><queue><name>orders.new</name><vpn-name>vpn-1</vpn-name><subscriptions/>'
            + `<count/><num-elements>${PAGE_SIZE}</num-elements></queue></show></rpc>`,
        );
    });

    it('writes the names into the request as XML text', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(subscriptionsReply([])));

        await createService(ctx).readTopics('my"vpn', 'my"q', signal);

        expect(fetchMock(ctx).mock.calls[0][1].body).toContain('<name>my&quot;q</name><vpn-name>my&quot;vpn</vpn-name>');
    });

    it('collects the topics of every page', async () => {
        vi.useFakeTimers();
        const ctx = createTestContext();
        fetchMock(ctx)
            .mockResolvedValueOnce(textRes(subscriptionsReply([{ name: 'q1', vpn: 'v', topics: ['b/b'] }], COOKIE)))
            .mockResolvedValueOnce(textRes(subscriptionsReply([{ name: 'q1', vpn: 'v', topics: ['a/a'] }])));

        const result = await afterPause(createService(ctx).readTopics('v', 'q1', signal));

        expect(result).toEqual({ ok: true, topics: ['a/a', 'b/b'] });
        expect(fetchMock(ctx)).toHaveBeenCalledTimes(2);
    });

    it('answers an empty list for a queue with no subscription', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(subscriptionsReply([])));

        expect(await createService(ctx).readTopics('v', 'q1', signal)).toEqual({ ok: true, topics: [] });
    });

    it('answers the error of a failed page', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(failRes(500, 'Server Error'));

        expect(await createService(ctx).readTopics('v', 'q1', signal)).toEqual({
            ok: false, error: 'Error fetching subscriptions (HTTP 500 Server Error)',
        });
    });

    it('answers an empty list without a request for a queue a Provisioned session may not see', async () => {
        const ctx = createTestContext({ managed: MANAGED });

        expect(await createService(ctx).readTopics('orders', 'audit.x', signal)).toEqual({ ok: true, topics: [] });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('refuses a name the filter gate rejects, and sends nothing', async () => {
        const ctx = createTestContext();

        expect(await createService(ctx).readTopics('v', 'a<b', signal)).toEqual({ ok: false, error: queueFilterProblem('a<b') });
        expect(await createService(ctx).readTopics('v&', 'q', signal)).toEqual({ ok: false, error: queueFilterProblem('v&') });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('answers "SEMP Not Connected" and sends nothing when SEMP is not connected', async () => {
        const ctx = createTestContext({ isSempConnected: false });

        expect(await createService(ctx).readTopics('v', 'q1', signal)).toEqual({ ok: false, error: 'SEMP Not Connected' });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('puts the signal on the request', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(textRes(subscriptionsReply([])));
        const mine = new AbortController();

        await createService(ctx).readTopics('v', 'q1', mine.signal);

        expect(fetchMock(ctx).mock.calls[0][1].signal).toBe(mine.signal);
    });
});

describe('queue-monitor/service listVpns', () => {
    it('lists the VPNs of a Direct session by live discovery, with the signal on the request', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(jsonRes({ data: [{ msgVpnName: 'vpn-1' }, { msgVpnName: 'vpn-2' }] }));
        const mine = new AbortController();

        const result = await createService(ctx).listVpns(mine.signal);

        expect(result).toEqual({ ok: true, vpns: ['vpn-1', 'vpn-2'] });
        const [path, init] = fetchMock(ctx).mock.calls[0];
        expect(path).toContain('/SEMP/v2/monitor/msgVpns');
        expect(init.signal).toBe(mine.signal);
    });

    it('lists the provisioned VPNs of a managed session without a request', async () => {
        const ctx = createTestContext({
            managed: {
                admin: false, username: 'u', broker: 'b1', vpns: ['orders', 'payments'], modules: ['queue-monitor'],
                operate: [{ brokers: 'b1', msgVpns: '*', queues: '*' }], readOnly: [],
            },
        });

        const result = await createService(ctx).listVpns(signal);

        expect(result).toEqual({ ok: true, vpns: ['orders', 'payments'] });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });

    it('fails with the error of a failed discovery page', async () => {
        const ctx = createTestContext();
        fetchMock(ctx).mockResolvedValueOnce(failRes(500, 'Server Error'));

        expect(await createService(ctx).listVpns(signal)).toEqual({ ok: false, error: 'Error fetching VPNs (HTTP 500 Server Error)' });
    });

    it('answers "SEMP Not Connected" and sends nothing when SEMP is not connected', async () => {
        const ctx = createTestContext({ isSempConnected: false });

        expect(await createService(ctx).listVpns(signal)).toEqual({ ok: false, error: 'SEMP Not Connected' });
        expect(fetchMock(ctx)).not.toHaveBeenCalled();
    });
});
