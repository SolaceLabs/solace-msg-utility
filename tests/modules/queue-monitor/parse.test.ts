import { describe, it, expect } from 'vitest';
import {
    detailRows, parseQueueInfo, parseQueueRates, rowKey, NO_RATES, type QueueDetail, type QueueRates,
} from '../../../src/modules/queue-monitor/parse';
import {
    detailReply, ratesReply, parseXml, clientsXml, eventXml,
    DETAIL_FIELDS, INFO_FIELDS, INFO_EXTRA, RATE_FIELDS, makeDetail,
} from './fixtures';

/** A detail without its eight throughput figures, which come from the other reply. */
function withoutRates(detail: QueueDetail): Omit<QueueDetail, keyof QueueRates> {
    return Object.fromEntries(Object.entries(detail).filter(([key]) => !(key in NO_RATES))) as Omit<QueueDetail, keyof QueueRates>;
}

describe('queue-monitor/parse', () => {
    describe('rowKey', () => {
        it('joins the VPN and the queue name', () => {
            expect(rowKey({ vpn: 'vpn-1', queue: 'orders.new' })).toBe('vpn-1/orders.new');
        });
    });

    describe('detailRows', () => {
        it('maps every detail element, reading the highest usage in bytes', () => {
            const doc = parseXml(detailReply([{ name: 'orders.new', vpn: 'vpn-1', fields: DETAIL_FIELDS }]));
            expect(detailRows(doc)).toEqual([{
                vpn: 'vpn-1', queue: 'orders.new',
                msgs: 1200, usage: 2048000, highWater: 5242880,
                binds: 3, ingress: true, egress: false,
            }]);
        });

        it('ignores the megabyte figure of the highest usage', () => {
            const fields = { ...DETAIL_FIELDS, 'high-water-mark-in-mb': '99' };
            expect(detailRows(parseXml(detailReply([{ name: 'q', vpn: 'v', fields }])))[0].highWater).toBe(5242880);
        });

        it.each([
            ['Up', true], ['up', true], ['Down', false], ['DOWN', false],
            ['Maintenance', null], ['', null],
        ])('reads the status text %j as %j', (text, expected) => {
            const fields = { ...DETAIL_FIELDS, 'ingress-config-status': text, 'egress-config-status': text };
            const [row] = detailRows(parseXml(detailReply([{ name: 'q', vpn: 'v', fields }])));
            expect(row.ingress).toBe(expected);
            expect(row.egress).toBe(expected);
        });

        it('lists queues in reply order, trimming the names', () => {
            const doc = parseXml(detailReply([
                { name: ' orders.new ', vpn: ' vpn-1 ', fields: DETAIL_FIELDS },
                { name: 'billing.events', vpn: 'vpn-2', fields: DETAIL_FIELDS },
            ]));
            expect(detailRows(doc).map(r => [r.vpn, r.queue])).toEqual([['vpn-1', 'orders.new'], ['vpn-2', 'billing.events']]);
        });

        it('skips a queue with no name or no message VPN, and keeps the others', () => {
            const doc = parseXml(detailReply([
                { vpn: 'vpn-1', fields: DETAIL_FIELDS },
                { name: 'no.vpn', fields: DETAIL_FIELDS },
                { name: '  ', vpn: 'vpn-1', fields: DETAIL_FIELDS },
                { name: 'billing.events', vpn: 'vpn-2', fields: DETAIL_FIELDS },
            ]));
            expect(detailRows(doc).map(r => r.queue)).toEqual(['billing.events']);
        });

        it('skips a queue that has no info element', () => {
            const doc = parseXml('<rpc-reply><rpc><show><queue><queues><queue><name>q</name></queue></queues></queue></show></rpc></rpc-reply>');
            expect(detailRows(doc)).toEqual([]);
        });

        it('gives null for an element that is missing, empty or not a finite number', () => {
            const missing = parseXml(detailReply([{ name: 'q', vpn: 'v' }]));
            expect(detailRows(missing)[0]).toEqual({
                vpn: 'v', queue: 'q', msgs: null, usage: null, highWater: null, binds: null, ingress: null, egress: null,
            });
            const fields = {
                'num-messages-spooled': '',
                'current-spool-usage-in-bytes': 'n/a',
                'high-water-mark-in-bytes': 'Infinity',
                'bind-count': '  ',
            };
            expect(detailRows(parseXml(detailReply([{ name: 'q', vpn: 'v', fields }])))[0]).toMatchObject({
                msgs: null, usage: null, highWater: null, binds: null,
            });
        });

        it('keeps a zero as zero, not null', () => {
            const fields = { ...DETAIL_FIELDS, 'num-messages-spooled': '0', 'high-water-mark-in-bytes': '0' };
            const [row] = detailRows(parseXml(detailReply([{ name: 'q', vpn: 'v', fields }])));
            expect(row.msgs).toBe(0);
            expect(row.highWater).toBe(0);
        });

        it('returns nothing for a reply that lists no queues', () => {
            expect(detailRows(parseXml(detailReply([])))).toEqual([]);
        });

        it('ignores a more-cookie element', () => {
            const doc = parseXml(detailReply([{ name: 'q', vpn: 'v', fields: DETAIL_FIELDS }], '<rpc><show/></rpc>'));
            expect(detailRows(doc)).toHaveLength(1);
        });
    });

    describe('parseQueueInfo', () => {
        const asked = { vpn: 'vpn-1', queue: 'orders.new' };
        const one = (fields = INFO_FIELDS, extra = INFO_EXTRA) =>
            parseXml(detailReply([{ name: asked.queue, vpn: asked.vpn, fields, extra }]));

        it('reads the figures, the settings, the alerts and the consumers of the queue', () => {
            expect(parseQueueInfo(one(), asked.vpn, asked.queue)).toEqual(withoutRates(makeDetail()));
        });

        it('picks the entry whose name and VPN equal the asked ones when the reply lists several', () => {
            const doc = parseXml(detailReply([
                { name: 'orders.new', vpn: 'vpn-2', fields: { ...INFO_FIELDS, 'bind-count': '9' } },
                { name: 'orders.newer', vpn: 'vpn-1', fields: { ...INFO_FIELDS, 'bind-count': '8' } },
                { name: 'orders.new', vpn: 'vpn-1', fields: { ...INFO_FIELDS, 'bind-count': '7' } },
            ]));

            expect(parseQueueInfo(doc, 'vpn-1', 'orders.new')?.binds).toBe(7);
            expect(parseQueueInfo(doc, 'vpn-2', 'orders.new')?.binds).toBe(9);
        });

        it('is null when the reply lists no such queue', () => {
            const doc = parseXml(detailReply([{ name: 'orders.newer', vpn: 'vpn-1', fields: INFO_FIELDS }]));
            expect(parseQueueInfo(doc, 'vpn-1', 'orders.new')).toBeNull();
            expect(parseQueueInfo(doc, 'vpn-2', 'orders.newer')).toBeNull();
            expect(parseQueueInfo(parseXml(detailReply([])), 'vpn-1', 'orders.new')).toBeNull();
        });

        it('gives null, and no consumers, for everything an empty entry does not hold', () => {
            const info = parseQueueInfo(one({}, ''), asked.vpn, asked.queue)!;

            expect(info).toEqual(withoutRates(makeDetail({
                    msgs: null, usage: null, highWater: null, binds: null, ingress: null, egress: null,
                    quotaMb: null, unacked: null, maxBinds: null, topicCount: null, consumers: [],
                    settings: {
                        access: null, durable: null, owner: null, permission: null, maxMsgSize: null, maxUnacked: null,
                        deadMessageQueue: null, respectTtl: null, maxTtl: null, redelivery: null, maxRedelivery: null,
                        deliveryDelay: null, rejectOnDiscard: null, spoolAlert: null, bindAlert: null,
                    },
                })));
        });

        it.each([
            ['Yes', true], ['yes', true], ['true', true], ['No', false], ['NO', false], ['false', false], ['maybe', null], ['', null],
        ])('reads the flag text %j as %j', (text, expected) => {
            const fields = { ...INFO_FIELDS, 'durable': text, 'respect-ttl': text, 'redelivery': text, 'reject-msg-to-sender-on-discard': text };
            const { settings } = parseQueueInfo(one(fields), asked.vpn, asked.queue)!;
            expect([settings.durable, settings.respectTtl, settings.redelivery, settings.rejectOnDiscard]).toEqual([expected, expected, expected, expected]);
        });

        it('keeps a zero setting as zero, and an empty dead message queue as none', () => {
            const fields = { ...INFO_FIELDS, 'max-ttl': '0', 'max-redelivery': '0', 'delivery-delay': '0', 'dead-message-queue': '  ' };
            const { settings } = parseQueueInfo(one(fields), asked.vpn, asked.queue)!;
            expect([settings.maxTtl, settings.maxRedelivery, settings.deliveryDelay, settings.deadMessageQueue]).toEqual([0, 0, 0, null]);
        });

        it('reads each alert by its name, whatever the order, and is null for one the reply lacks', () => {
            const extra = eventXml([['spool-usage', '90', '70'], ['bind-count', '50', '']]);
            const { settings } = parseQueueInfo(one(INFO_FIELDS, extra), asked.vpn, asked.queue)!;

            expect(settings.spoolAlert).toEqual({ set: 90, clear: 70 });
            expect(settings.bindAlert).toEqual({ set: 50, clear: null });
            const none = parseQueueInfo(one(INFO_FIELDS, eventXml([['reject-low-priority-msg-limit', '80', '60']])), asked.vpn, asked.queue)!;
            expect([none.settings.spoolAlert, none.settings.bindAlert]).toEqual([null, null]);
        });

        it('lists the consumers in reply order, with null for what a client does not report, and leaves out one with no name', () => {
            const extra = clientsXml([
                { 'name': ' client-z ', 'is-active': 'Active-Consumer', 'flow-id': 'x' },
                { 'is-active': 'Active-Consumer', 'flow-id': '1' },
                { 'name': 'client-y', 'connect-time-seconds': '0', 'window-size': '0' },
            ]);
            const { consumers } = parseQueueInfo(one(INFO_FIELDS, extra), asked.vpn, asked.queue)!;

            expect(consumers).toEqual([
                { name: 'client-z', state: 'Active-Consumer', connectTime: null, connectSeconds: null, flowId: null, windowSize: null },
                { name: 'client-y', state: null, connectTime: null, connectSeconds: 0, flowId: null, windowSize: 0 },
            ]);
        });

        it('does not take a client of another element for a consumer', () => {
            const extra = '<other><clients><client><name>stray</name></client></clients></other>';
            expect(parseQueueInfo(one(INFO_FIELDS, extra), asked.vpn, asked.queue)!.consumers).toEqual([]);
        });
    });

    describe('parseQueueRates', () => {
        const asked = { vpn: 'vpn-1', queue: 'orders.new' };

        it('maps every rate element, keeping decimals', () => {
            const doc = parseXml(ratesReply([{ name: asked.queue, vpn: asked.vpn, fields: RATE_FIELDS }]));
            expect(parseQueueRates(doc, asked.vpn, asked.queue)).toEqual({
                rx: 12, tx: 7, avgRx: 10.5, avgTx: 6,
                rxBytes: 1536, txBytes: 900, avgRxBytes: 1200, avgTxBytes: 800,
            });
        });

        it('gives null for every rate when the entry has no rates element', () => {
            const doc = parseXml(ratesReply([{ name: asked.queue, vpn: asked.vpn }]));
            expect(parseQueueRates(doc, asked.vpn, asked.queue)).toEqual(NO_RATES);
        });

        it('gives null for a rate that is empty or not a number', () => {
            const fields = { ...RATE_FIELDS, 'current-ingress-rate-per-second': '', 'current-egress-rate-per-second': 'x' };
            const rates = parseQueueRates(parseXml(ratesReply([{ name: asked.queue, vpn: asked.vpn, fields }])), asked.vpn, asked.queue)!;
            expect(rates.rx).toBeNull();
            expect(rates.tx).toBeNull();
            expect(rates.avgRx).toBe(10.5);
        });

        it('picks the entry whose name and VPN equal the asked ones, and is null when there is none', () => {
            const doc = parseXml(ratesReply([
                { name: 'orders.new', vpn: 'vpn-2', fields: { ...RATE_FIELDS, 'current-ingress-rate-per-second': '99' } },
                { name: 'orders.new', vpn: 'vpn-1', fields: RATE_FIELDS },
            ]));

            expect(parseQueueRates(doc, 'vpn-1', 'orders.new')?.rx).toBe(12);
            expect(parseQueueRates(doc, 'vpn-2', 'orders.new')?.rx).toBe(99);
            expect(parseQueueRates(doc, 'vpn-3', 'orders.new')).toBeNull();
        });
    });
});
