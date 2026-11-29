import { describe, it, expect } from 'vitest';
import {
    detailHtml, diffDetail, formatClock, loadingHtml, missingHtml,
    type DetailDeltas, type TopicsView,
} from '../../../src/modules/queue-monitor/detail-view';
import { MAX_RENDERED_ROWS } from '../../../src/modules/queue-monitor/table';
import type { QueueConsumer, QueueSettings } from '../../../src/modules/queue-monitor/parse';
import { makeDetail } from './fixtures';

const READ_AT = new Date(2026, 0, 1, 10, 0, 7);
const TOPICS: TopicsView = { topics: ['orders/new/>', 'orders/*/created'], readAt: READ_AT, error: null };

function render(detail = makeDetail(), deltas: DetailDeltas = {}, topics: TopicsView = TOPICS): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML = detailHtml(detail, deltas, topics);
    return root;
}

const text = (e: Element | null | undefined): string => (e as Element).textContent as string;

function box(root: HTMLElement, title: string): HTMLElement {
    const found = [...root.querySelectorAll<HTMLElement>('.qmon-box')].find(b => text(b.querySelector('.qmon-box-head span')) === title);
    return found as HTMLElement;
}

function stat(root: HTMLElement, boxTitle: string, label: string): HTMLElement {
    const found = [...box(root, boxTitle).querySelectorAll<HTMLElement>('.qmon-stat')]
        .find(s => text(s.querySelector('.qmon-stat-label')) === label);
    return found as HTMLElement;
}

const value = (s: HTMLElement): string => text(s.querySelector('.qmon-stat-value > span'));
const sub = (s: HTMLElement): string | null => s.querySelector('.qmon-stat-sub')?.textContent ?? null;

function section(root: HTMLElement, heading: string): HTMLElement {
    const found = [...root.querySelectorAll<HTMLElement>('.qmon-detail-section')]
        .find(s => s.querySelector('h4')?.textContent?.startsWith(heading));
    return found as HTMLElement;
}

function settings(root: HTMLElement): Record<string, string> {
    return Object.fromEntries([...root.querySelectorAll('.qmon-prop')].map(p => [text(p.querySelector('dt')), text(p.querySelector('dd'))]));
}

const NO_SETTINGS: QueueSettings = {
    access: null, durable: null, owner: null, permission: null, maxMsgSize: null, maxUnacked: null,
    deadMessageQueue: null, respectTtl: null, maxTtl: null, redelivery: null, maxRedelivery: null,
    deliveryDelay: null, rejectOnDiscard: null, spoolAlert: null, bindAlert: null,
};

describe('queue-monitor/detail-view', () => {
    describe('diffDetail', () => {
        it('is empty when there is no previous poll', () => {
            expect(diffDetail(null, makeDetail())).toEqual({});
        });

        it('gives the change of each marked figure that moved, and leaves out the rest', () => {
            const before = makeDetail();
            const now = makeDetail({ msgs: 1250, usage: 1000000, rx: 12, tx: 3, binds: 4, unacked: 8 });
            expect(diffDetail(before, now)).toEqual({ msgs: 50, usage: 1000000 - 2048000, tx: -4, binds: 1 });
        });

        it('leaves out a figure that is unknown on either side', () => {
            expect(diffDetail(makeDetail({ msgs: null }), makeDetail({ msgs: 5 }))).toEqual({});
            expect(diffDetail(makeDetail({ msgs: 5 }), makeDetail({ msgs: null }))).toEqual({});
        });
    });

    describe('formatClock', () => {
        it('writes a time of day with two digits for each part', () => {
            expect(formatClock(new Date(2026, 0, 1, 9, 5, 3))).toBe('09:05:03');
        });
    });

    describe('the changing values', () => {
        it('shows the state, rates, averages and sizes of a busy queue in three boxes', () => {
            const root = render();

            expect(text(box(root, 'Incoming').querySelector('.qmon-state'))).toBe('On');
            expect(value(stat(root, 'Incoming', 'Messages'))).toBe('12 msg/s');
            expect(sub(stat(root, 'Incoming', 'Messages'))).toBe('Average 10.5 msg/s');
            expect(value(stat(root, 'Incoming', 'Bytes'))).toBe('1.5 KB/s');
            expect(sub(stat(root, 'Incoming', 'Bytes'))).toBe('Average 1.17 KB/s');

            expect(box(root, 'In the queue').querySelector('.qmon-state')).toBeNull();
            expect(value(stat(root, 'In the queue', 'Messages'))).toBe('1,200');
            expect(value(stat(root, 'In the queue', 'Spool usage'))).toBe('1.95 MB');
            expect(value(stat(root, 'In the queue', 'Highest usage'))).toBe('5 MB');
            expect(value(stat(root, 'In the queue', 'Not acknowledged'))).toBe('8');

            const outState = box(root, 'Outgoing').querySelector('.qmon-state')!;
            expect(outState.textContent).toBe('Off');
            expect(outState.classList.contains('qmon-state-off')).toBe(true);
            expect(value(stat(root, 'Outgoing', 'Messages'))).toBe('7 msg/s');
            expect(sub(stat(root, 'Outgoing', 'Messages'))).toBe('Average 6 msg/s');
            expect(value(stat(root, 'Outgoing', 'Bytes'))).toBe('900 B/s');
            expect(value(stat(root, 'Outgoing', 'Consumers'))).toBe('3');
            expect(sub(stat(root, 'Outgoing', 'Consumers'))).toBe('of 1,000 allowed');
        });

        it('does not tint a figure that did not move', () => {
            const root = render();
            expect(root.querySelectorAll('.qmon-rose, .qmon-fell')).toHaveLength(0);
            expect(root.querySelector('.qmon-stat-value .qmon-mark')!.innerHTML).toBe('');
        });

        it('marks a figure that rose or fell since the previous poll, with the size of the move', () => {
            const root = render(makeDetail(), { msgs: 50, rx: -2, rxBytes: 2048, usage: 1048576 });

            const rose = stat(root, 'In the queue', 'Messages').querySelector('.qmon-stat-value')!;
            expect(rose.classList.contains('qmon-rose')).toBe(true);
            expect(rose.getAttribute('title')).toBe('Rose by 50 since the last poll');
            expect(rose.querySelector('.qmon-mark svg')).not.toBeNull();

            const fell = stat(root, 'Incoming', 'Messages').querySelector('.qmon-stat-value')!;
            expect(fell.classList.contains('qmon-fell')).toBe(true);
            expect(fell.getAttribute('title')).toBe('Fell by 2 msg/s since the last poll');

            expect(stat(root, 'Incoming', 'Bytes').querySelector('.qmon-stat-value')!.getAttribute('title')).toBe('Rose by 2 KB/s since the last poll');
            expect(stat(root, 'In the queue', 'Spool usage').querySelector('.qmon-stat-value')!.getAttribute('title')).toBe('Rose by 1 MB since the last poll');
            expect(root.querySelectorAll('.qmon-rose, .qmon-fell')).toHaveLength(4);
        });

        it('shows the share of the quota with a meter, and leaves its width to the caller', () => {
            const root = render(makeDetail({ usage: 524288000 }));
            const spool = stat(root, 'In the queue', 'Spool usage');
            expect(sub(spool)).toBe('10% of the 5,000 MB quota');
            expect(spool.querySelector<HTMLElement>('[data-meter]')!.dataset.meter).toBe('10.0');
            expect(root.querySelector('[style]')).toBeNull();
        });

        it('keeps a decimal for a share under 10 percent and stops the meter at 100 percent', () => {
            expect(sub(stat(render(makeDetail({ usage: 26214400 })), 'In the queue', 'Spool usage'))).toBe('0.5% of the 5,000 MB quota');
            const over = stat(render(makeDetail({ usage: 6000 * 1048576 })), 'In the queue', 'Spool usage');
            expect(sub(over)).toBe('100% of the 5,000 MB quota');
            expect(over.querySelector<HTMLElement>('[data-meter]')!.dataset.meter).toBe('100.0');
        });

        it.each([
            ['the quota is unknown', { quotaMb: null }],
            ['the quota is nil', { quotaMb: 0 }],
            ['the usage is unknown', { usage: null }],
        ])('shows no share and no meter when %s', (_name, overrides) => {
            const spool = stat(render(makeDetail(overrides)), 'In the queue', 'Spool usage');
            expect(sub(spool)).toBeNull();
            expect(spool.querySelector('.qmon-meter')).toBeNull();
        });

        it('shows a dash for every figure the broker did not report', () => {
            const root = render(makeDetail({
                msgs: null, usage: null, highWater: null, unacked: null, binds: null, maxBinds: null,
                ingress: null, egress: null,
                rx: null, tx: null, avgRx: null, avgTx: null, rxBytes: null, txBytes: null, avgRxBytes: null, avgTxBytes: null,
            }));

            expect(text(box(root, 'Incoming').querySelector('.qmon-state'))).toBe('-');
            expect(text(box(root, 'Outgoing').querySelector('.qmon-state'))).toBe('-');
            expect(box(root, 'Outgoing').querySelector('.qmon-state-off')).toBeNull();
            for (const [boxTitle, label] of [
                ['Incoming', 'Messages'], ['Incoming', 'Bytes'], ['In the queue', 'Messages'], ['In the queue', 'Spool usage'],
                ['In the queue', 'Highest usage'], ['In the queue', 'Not acknowledged'], ['Outgoing', 'Messages'],
                ['Outgoing', 'Bytes'], ['Outgoing', 'Consumers'],
            ]) {
                expect(value(stat(root, boxTitle, label))).toBe('-');
            }
            expect(sub(stat(root, 'Incoming', 'Messages'))).toBe('Average -');
            expect(sub(stat(root, 'Outgoing', 'Bytes'))).toBe('Average -');
            expect(sub(stat(root, 'Outgoing', 'Consumers'))).toBeNull();
        });
    });

    describe('consumers', () => {
        it('lists each client with its state, connect time, flow ID and window', () => {
            const consumers = section(render(), 'Consumers');
            expect(text(consumers.querySelector('h4'))).toBe('Consumers (2)');
            const rows = [...consumers.querySelectorAll('tbody tr')].map(tr => [...tr.children].map(td => td.textContent));
            const when = (seconds: number): string => {
                const d = new Date(seconds * 1000);
                const pad = (n: number): string => String(n).padStart(2, '0');
                return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
            };
            expect(rows).toEqual([
                ['client-a', 'Active-Consumer', when(1795784682), '19', '255'],
                ['client-b', 'Active-Browser', when(1795827600), '20', '1'],
            ]);
        });

        it('falls back to the broker\'s own text for the connect time, then to a dash', () => {
            const consumers: QueueConsumer[] = [
                { name: 'client-a', state: null, connectTime: '2026-11-27 21:04:42 +08', connectSeconds: null, flowId: null, windowSize: null },
                { name: 'client-b', state: null, connectTime: null, connectSeconds: null, flowId: null, windowSize: null },
            ];
            const rows = [...section(render(makeDetail({ consumers })), 'Consumers').querySelectorAll('tbody tr')]
                .map(tr => [...tr.children].map(td => td.textContent));
            expect(rows).toEqual([
                ['client-a', '-', '2026-11-27 21:04:42 +08', '-', '-'],
                ['client-b', '-', '-', '-', '-'],
            ]);
        });

        it('says in one line that no consumer is bound', () => {
            const consumers = section(render(makeDetail({ consumers: [] })), 'Consumers');
            expect(text(consumers.querySelector('h4'))).toBe('Consumers (0)');
            const empty = consumers.querySelector('tbody tr.qmon-empty > td')!;
            expect(empty.textContent).toBe('No consumer is bound to this queue.');
            expect(empty.getAttribute('colspan')).toBe('5');
        });

        it('shows the first rows and a note when there are more than the table\'s cap', () => {
            const many: QueueConsumer[] = Array.from({ length: MAX_RENDERED_ROWS + 100 }, (_, i) => (
                { name: `client-${i}`, state: 'Active-Consumer', connectTime: null, connectSeconds: null, flowId: i, windowSize: 1 }
            ));
            const consumers = section(render(makeDetail({ consumers: many })), 'Consumers');
            expect(text(consumers.querySelector('h4'))).toBe('Consumers (600)');
            expect(consumers.querySelectorAll('tbody tr:not(.qmon-more)')).toHaveLength(MAX_RENDERED_ROWS);
            expect(text(consumers.querySelector('tr.qmon-more > td'))).toBe('Showing the first 500 of 600 consumers.');
        });

        it('shows no note when the list fits exactly', () => {
            const exact: QueueConsumer[] = Array.from({ length: MAX_RENDERED_ROWS }, (_, i) => (
                { name: `client-${i}`, state: null, connectTime: null, connectSeconds: null, flowId: null, windowSize: null }
            ));
            expect(section(render(makeDetail({ consumers: exact })), 'Consumers').querySelector('tr.qmon-more')).toBeNull();
        });

        it('writes a hostile client name as text', () => {
            const consumers: QueueConsumer[] = [
                { name: '<img src=x onerror=alert(1)>', state: '<b>x</b>', connectTime: '<i>y</i>', connectSeconds: null, flowId: 1, windowSize: 1 },
            ];
            const root = render(makeDetail({ consumers }));
            expect(root.querySelector('img, b, i')).toBeNull();
            expect(text(section(root, 'Consumers').querySelector('tbody td'))).toBe('<img src=x onerror=alert(1)>');
        });
    });

    describe('topic subscriptions', () => {
        it('lists the topics with the time they were read', () => {
            const topics = section(render(), 'Topic subscriptions');
            expect(text(topics.querySelector('h4'))).toBe('Topic subscriptions (2)');
            expect([...topics.querySelectorAll('tbody td')].map(td => td.textContent)).toEqual(['orders/new/>', 'orders/*/created']);
            expect(text(topics.querySelector('.qmon-detail-note'))).toBe('Read at 10:00:07.');
            expect(topics.querySelector('.qmon-error')).toBeNull();
        });

        it('says that the list is being read before the first read has finished', () => {
            const topics = section(render(makeDetail(), {}, { topics: null, error: null }), 'Topic subscriptions');
            expect(text(topics.querySelector('h4'))).toBe('Topic subscriptions');
            expect(text(topics.querySelector('.qmon-detail-note'))).toBe('Reading the topic subscriptions...');
            expect(topics.querySelector('table')).toBeNull();
        });

        it('shows the error and no list when the first read failed', () => {
            const topics = section(render(makeDetail(), {}, { topics: null, error: 'SEMP Not Connected' }), 'Topic subscriptions');
            expect(text(topics.querySelector('.qmon-error'))).toBe('Could not read the topic subscriptions: SEMP Not Connected');
            expect(topics.textContent).not.toContain('Reading');
            expect(topics.querySelector('table')).toBeNull();
        });

        it('keeps the list and the read time when a later read failed, and shows the error under them', () => {
            const topics = section(render(makeDetail(), {}, { ...TOPICS, error: 'Error fetching subscriptions' }), 'Topic subscriptions');
            expect(topics.querySelectorAll('tbody td')).toHaveLength(2);
            expect(topics.textContent).toContain('Read at 10:00:07.');
            expect(text(topics.querySelector('.qmon-error'))).toBe('Could not read the topic subscriptions: Error fetching subscriptions');
        });

        it('says in one line that the queue has no subscription', () => {
            const topics = section(render(makeDetail(), {}, { topics: [], readAt: READ_AT, error: null }), 'Topic subscriptions');
            expect(text(topics.querySelector('h4'))).toBe('Topic subscriptions (0)');
            expect(text(topics.querySelector('tr.qmon-empty td'))).toBe('This queue has no topic subscription.');
        });

        it('shows the first rows and a note when there are more than the table\'s cap', () => {
            const many = Array.from({ length: 1234 }, (_, i) => `topic/${i}`);
            const topics = section(render(makeDetail(), {}, { topics: many, readAt: READ_AT, error: null }), 'Topic subscriptions');
            expect(text(topics.querySelector('h4'))).toBe('Topic subscriptions (1,234)');
            expect(topics.querySelectorAll('tbody tr:not(.qmon-more)')).toHaveLength(MAX_RENDERED_ROWS);
            expect(text(topics.querySelector('tr.qmon-more > td'))).toBe('Showing the first 500 of 1,234 topic subscriptions.');
        });

        it('writes a hostile topic and a hostile error as text', () => {
            const view: TopicsView = { topics: ['<img src=x onerror=alert(1)>'], readAt: READ_AT, error: '<b>bad</b>' };
            const root = render(makeDetail(), {}, view);
            expect(root.querySelector('img, b')).toBeNull();
            expect(text(section(root, 'Topic subscriptions').querySelector('tbody td'))).toBe('<img src=x onerror=alert(1)>');
        });
    });

    describe('settings', () => {
        it('lists the settings of the queue, after everything else', () => {
            const root = render();
            const headings = [...root.querySelectorAll('.qmon-detail-section h4')].map(h => h.textContent);
            expect(headings).toEqual(['Consumers (2)', 'Topic subscriptions (2)', 'Settings']);
            expect(settings(root)).toEqual({
                'Access type': 'exclusive',
                'Durable': 'Yes',
                'Owner': 'app-orders',
                'Permission for other users': 'Consume (1100)',
                'Quota': '5,000 MB',
                'Maximum message size': '10,000,000 bytes',
                'Maximum consumers': '1,000',
                'Maximum unacknowledged per consumer': '10,000',
                'Dead message queue': '#DEAD_MSG_QUEUE',
                'Respect TTL': 'No',
                'Maximum TTL': '3,600 s',
                'Redelivery': 'Yes',
                'Maximum redeliveries': '5',
                'Delivery delay': '30 s',
                'Reject to sender on discard': 'Yes',
                'Spool usage alert': 'at 25%, clears at 18%',
                'Consumer count alert': 'at 80%, clears at 60%',
            });
        });

        it('says "no limit" for a zero limit and "None" for a queue without a dead message queue', () => {
            const base = makeDetail().settings;
            const shown = settings(render(makeDetail({ settings: { ...base, maxTtl: 0, maxRedelivery: 0, deadMessageQueue: null, durable: false } })));
            expect(shown['Maximum TTL']).toBe('0 (no limit)');
            expect(shown['Maximum redeliveries']).toBe('0 (no limit)');
            expect(shown['Dead message queue']).toBe('None');
            expect(shown['Durable']).toBe('No');
        });

        it('writes an alert with no clear level, and an alert with no set level', () => {
            const base = makeDetail().settings;
            const shown = settings(render(makeDetail({
                settings: { ...base, spoolAlert: { set: 25, clear: null }, bindAlert: { set: null, clear: 60 } },
            })));
            expect(shown['Spool usage alert']).toBe('at 25%');
            expect(shown['Consumer count alert']).toBe('-');
        });

        it('shows a dash for every setting the broker did not report', () => {
            const shown = settings(render(makeDetail({ quotaMb: null, maxBinds: null, settings: { ...NO_SETTINGS, deadMessageQueue: '#DMQ' } })));
            expect(Object.entries(shown).filter(([, v]) => v !== '-').map(([k]) => k)).toEqual(['Dead message queue']);
            expect(Object.keys(shown)).toHaveLength(17);
        });

        it('writes a hostile owner as text', () => {
            const base = makeDetail().settings;
            const root = render(makeDetail({ settings: { ...base, owner: '<img src=x onerror=alert(1)>', deadMessageQueue: '<b>q</b>' } }));
            expect(root.querySelector('img, b')).toBeNull();
            expect(settings(root)['Owner']).toBe('<img src=x onerror=alert(1)>');
        });
    });

    describe('the messages', () => {
        it('says that the queue is being read', () => {
            expect(loadingHtml()).toContain('Reading the queue...');
        });

        it('says that the queue is not on the broker', () => {
            const p = document.createElement('div');
            p.innerHTML = missingHtml();
            expect(p.textContent).toBe('This queue is not on the broker. It may have been deleted, or you may not have access to it.');
        });
    });
});
