import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createQueueDetail, type QueueDetailPopup } from '../../../src/modules/queue-monitor/detail';
import { POLL_INTERVAL_MS, IDLE_PAUSE_MS } from '../../../src/modules/queue-monitor/module';
import type { DetailResult, TopicsResult } from '../../../src/modules/queue-monitor/service';
import type { QueueDetail } from '../../../src/modules/queue-monitor/parse';
import { PAGE_DELAY_MS } from '../../../src/core/services/semp-discovery';
import { required } from '../../../src/core/dom';
import { logger } from '../../../src/core/logger';
import { loadModuleDOM } from '../../helpers/loadModuleDOM';
import { makeDetail } from './fixtures';

const service = { readQueue: vi.fn(), readTopics: vi.fn() };

let container: HTMLElement;
let onClose: ReturnType<typeof vi.fn<() => void>>;
let popup: QueueDetailPopup;

const flush = () => vi.advanceTimersByTimeAsync(0);
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
}

const found = (overrides: Partial<QueueDetail> = {}): DetailResult => ({ kind: 'found', detail: makeDetail(overrides) });
const topics = (...names: string[]): TopicsResult => ({ ok: true, topics: names });

const el = <T extends HTMLElement = HTMLElement>(selector: string): T => required<T>(container, selector);
const dialog = (): HTMLDialogElement => el<HTMLDialogElement>('#qmon-detail');
const refreshButton = (): HTMLButtonElement => el<HTMLButtonElement>('#btn-qmon-detail-refresh');
const status = (): string => el('#qmon-detail-status').textContent as string;
const body = (): string => el('#qmon-detail-body').textContent as string;

/** Open a queue and let its first poll finish, topics read included. */
async function openAndSettle(vpn = 'vpn-1', queue = 'orders.new'): Promise<void> {
    popup.open(vpn, queue);
    await advance(PAGE_DELAY_MS);
}

/** A queue read that takes `ms` to answer, once. */
function slowOnce(ms: number, result: DetailResult = found()): void {
    service.readQueue.mockImplementationOnce(async () => {
        await new Promise(r => setTimeout(r, ms));
        return result;
    });
}

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 10, 0, 0));
    service.readQueue.mockReset();
    service.readTopics.mockReset();
    service.readQueue.mockResolvedValue(found());
    service.readTopics.mockResolvedValue(topics('orders/new/>', 'orders/*/created'));
    container = loadModuleDOM('queue-monitor');
    onClose = vi.fn<() => void>();
    popup = createQueueDetail(container, { service, intervalMs: POLL_INTERVAL_MS, idleMs: IDLE_PAUSE_MS, onClose });
});

afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('queue-monitor/detail opening', () => {
    it('shows the dialog with the queue and VPN, and polls the queue at once', async () => {
        popup.open('vpn-1', 'orders.new');

        expect(dialog().open).toBe(true);
        expect(popup.isOpen()).toBe(true);
        expect(el('#qmon-detail-title').textContent).toBe('orders.new');
        expect(el('#qmon-detail-vpn').textContent).toBe('Message VPN vpn-1');
        expect(body()).toBe('Reading the queue...');
        expect(status()).toBe('Polling...');
        expect(container.querySelector('#qmon-detail-status .spinner-sm')).not.toBeNull();
        expect(refreshButton().disabled).toBe(true);
        expect(service.readQueue).toHaveBeenCalledTimes(1);
        expect(service.readQueue).toHaveBeenCalledWith('vpn-1', 'orders.new', expect.any(AbortSignal));
    });

    it('opens with the focus on the scrolling body, on a first open and on a reopen', async () => {
        const scroller = container.querySelector<HTMLElement>('#qmon-detail .modal-body');

        popup.open('vpn-1', 'orders.new');
        expect(document.activeElement).toBe(scroller);
        await advance(PAGE_DELAY_MS);

        popup.close();
        (document.activeElement as HTMLElement).blur();
        popup.open('vpn-1', 'orders.new');
        expect(document.activeElement).toBe(scroller);
        expect(refreshButton().disabled).toBe(true);
    });

    it('draws the values when the first read comes back, and counts down to the next poll', async () => {
        popup.open('vpn-1', 'orders.new');
        await flush();

        expect(body()).toContain('1,200');
        expect(body()).toContain('Consumers (2)');
        expect(body()).toContain('Settings');
        expect(refreshButton().disabled).toBe(true);

        await advance(PAGE_DELAY_MS);
        expect(status()).toBe('Updated 10:00:00. Next poll in 30 s.');
        expect(refreshButton().disabled).toBe(false);
        await advance(3000);
        expect(status()).toBe('Updated 10:00:00. Next poll in 27 s.');
    });

    it('sets the width of the spool meter from code', async () => {
        service.readQueue.mockResolvedValue(found({ usage: 524288000 }));
        await openAndSettle();

        const meter = container.querySelector<HTMLElement>('#qmon-detail-body .qmon-meter > span')!;
        expect(parseFloat(meter.style.width)).toBe(10);
        expect(dialog().querySelectorAll('[style]')).toHaveLength(1);
    });

    it('writes a hostile queue name, VPN, client and topic as text', async () => {
        const evil = '<img src=x onerror=alert(1)>';
        service.readQueue.mockResolvedValue(found({
            consumers: [{ name: evil, state: null, connectTime: null, connectSeconds: null, flowId: null, windowSize: null }],
        }));
        service.readTopics.mockResolvedValue(topics(evil));
        await openAndSettle(evil, evil);

        expect(dialog().querySelector('img')).toBeNull();
        expect(el('#qmon-detail-title').textContent).toBe(evil);
        expect(el('#qmon-detail-vpn').textContent).toBe(`Message VPN ${evil}`);
        expect(body()).toContain(evil);
    });

    it('starts afresh for a second queue: no values, marks or topics of the first', async () => {
        service.readQueue.mockResolvedValue(found({ msgs: 111111 }));
        await openAndSettle('vpn-1', 'orders.new');
        popup.close();

        service.readQueue.mockResolvedValue(found({ msgs: 222 }));
        popup.open('vpn-2', 'billing.events');
        expect(el('#qmon-detail-title').textContent).toBe('billing.events');
        expect(body()).toBe('Reading the queue...');
        await advance(PAGE_DELAY_MS);

        expect(body()).toContain('222');
        expect(body()).not.toContain('111,111');
        expect(dialog().querySelectorAll('.qmon-rose, .qmon-fell')).toHaveLength(0);
        expect(service.readTopics).toHaveBeenCalledTimes(2);
        expect(service.readTopics).toHaveBeenLastCalledWith('vpn-2', 'billing.events', expect.any(AbortSignal));
    });
});

describe('queue-monitor/detail polling', () => {
    it('starts the next poll 30 s after the previous one ends', async () => {
        await openAndSettle();
        slowOnce(10_000);
        await advance(POLL_INTERVAL_MS);
        expect(service.readQueue).toHaveBeenCalledTimes(2);

        await advance(10_000);
        expect(status()).toBe('Updated 10:00:40. Next poll in 30 s.');
        await advance(POLL_INTERVAL_MS - 1);
        expect(service.readQueue).toHaveBeenCalledTimes(2);
        await advance(1);
        expect(service.readQueue).toHaveBeenCalledTimes(3);
    });

    it('polls at once from Refresh data, and starts no second poll while one runs', async () => {
        await openAndSettle();
        const hold = deferred<DetailResult>();
        service.readQueue.mockReturnValueOnce(hold.promise);

        refreshButton().click();
        expect(service.readQueue).toHaveBeenCalledTimes(2);
        expect(refreshButton().disabled).toBe(true);
        refreshButton().click();
        await advance(5 * POLL_INTERVAL_MS - 1);
        expect(service.readQueue).toHaveBeenCalledTimes(2);

        hold.resolve(found());
        await advance(PAGE_DELAY_MS);
        expect(refreshButton().disabled).toBe(false);
    });

    it.each(['keydown', 'pointerdown', 'wheel'])('pauses after five idle minutes and carries on at a %s in the popup', async (eventType) => {
        await openAndSettle();

        await advance(IDLE_PAUSE_MS + POLL_INTERVAL_MS);
        const reads = service.readQueue.mock.calls.length;
        expect(el('#qmon-detail-status .badge').textContent).toBe('Paused');
        expect(status()).toContain('No activity for 5 minutes. Use the page or press Refresh data to carry on.');
        expect(refreshButton().disabled).toBe(false);

        await advance(120_000);
        expect(service.readQueue).toHaveBeenCalledTimes(reads);

        dialog().dispatchEvent(new Event(eventType, { bubbles: true }));
        await flush();
        expect(service.readQueue).toHaveBeenCalledTimes(reads + 1);
    });

    it('carries on from Refresh data when paused', async () => {
        await openAndSettle();
        await advance(IDLE_PAUSE_MS + POLL_INTERVAL_MS);
        const reads = service.readQueue.mock.calls.length;

        refreshButton().click();
        await flush();

        expect(service.readQueue).toHaveBeenCalledTimes(reads + 1);
    });

    it('logs a poll that throws, shows it on the status line and keeps the values and the cycle going', async () => {
        const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
        await openAndSettle();
        const fault = new Error('render choked');
        service.readQueue.mockImplementationOnce(() => { throw fault; });
        await advance(POLL_INTERVAL_MS);

        expect(error).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith('[QueueMonitor] Queue poll of vpn-1/orders.new threw', fault);
        expect(status()).toContain('Could not read the queue: render choked');
        expect(body()).toContain('Incoming');

        await advance(POLL_INTERVAL_MS);
        expect(service.readQueue).toHaveBeenCalledTimes(3);
        expect(status()).not.toContain('Could not read the queue');
        error.mockRestore();
    });

    it('marks the figures that rose and fell since the previous poll of the popup', async () => {
        service.readQueue.mockResolvedValueOnce(found({ msgs: 100, tx: 7 }));
        service.readQueue.mockResolvedValue(found({ msgs: 150, tx: 5 }));
        await openAndSettle();
        expect(dialog().querySelectorAll('.qmon-rose, .qmon-fell')).toHaveLength(0);

        await advance(POLL_INTERVAL_MS);

        const rose = dialog().querySelector('.qmon-rose')!;
        expect(rose.getAttribute('title')).toBe('Rose by 50 since the last poll');
        expect(dialog().querySelector('.qmon-fell')!.getAttribute('title')).toBe('Fell by 2 msg/s since the last poll');
    });
});

describe('queue-monitor/detail closing', () => {
    it('closes from the X button, and tells the module once', async () => {
        await openAndSettle();

        const x = el<HTMLButtonElement>('#btn-qmon-detail-close');
        expect(x.classList.contains('modal-close')).toBe(true);
        x.click();

        expect(dialog().open).toBe(false);
        expect(popup.isOpen()).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes when the dialog closes itself, as it does on Escape', async () => {
        await openAndSettle();

        dialog().close();

        expect(popup.isOpen()).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes on a click outside the dialog box, and stays open for a click inside it', async () => {
        await openAndSettle();

        el('#qmon-detail-body').dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 5, clientY: 5 }));
        dialog().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 0, clientY: 0 }));
        expect(dialog().open).toBe(true);

        dialog().dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 5, clientY: 5 }));
        expect(dialog().open).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('closes from close(), and does nothing when it is already closed', async () => {
        await openAndSettle();

        popup.close();
        popup.close();

        expect(dialog().open).toBe(false);
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('does not tell the module when close() finds the popup closed', () => {
        popup.close();
        expect(onClose).not.toHaveBeenCalled();
    });

    it('tells the module before the dialog\'s own close event arrives, and not again at it', async () => {
        await openAndSettle();
        // A browser queues the close event; hold it back to see what close() does on its own.
        const queued: (() => void)[] = [];
        vi.spyOn(dialog(), 'close').mockImplementation(() => {
            dialog().removeAttribute('open');
            queued.push(() => dialog().dispatchEvent(new Event('close')));
        });

        popup.close();
        expect(onClose).toHaveBeenCalledTimes(1);
        queued.forEach(fire => fire());
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('aborts the poll in flight and polls no more', async () => {
        const hold = deferred<DetailResult>();
        service.readQueue.mockReturnValueOnce(hold.promise);
        popup.open('vpn-1', 'orders.new');
        const signal = service.readQueue.mock.calls[0][2] as AbortSignal;
        expect(signal.aborted).toBe(false);

        popup.close();
        expect(signal.aborted).toBe(true);
        expect(status()).toBe('');

        await advance(10 * POLL_INTERVAL_MS);
        expect(service.readQueue).toHaveBeenCalledTimes(1);
    });

    it('drops a result that arrives after the popup closed', async () => {
        const hold = deferred<DetailResult>();
        service.readQueue.mockReturnValueOnce(hold.promise);
        popup.open('vpn-1', 'orders.new');
        popup.close();

        hold.resolve(found());
        await advance(PAGE_DELAY_MS);

        expect(body()).toBe('Reading the queue...');
        expect(service.readTopics).not.toHaveBeenCalled();
    });

    it('drops the result of the queue that was open when another queue is open now', async () => {
        const hold = deferred<DetailResult>();
        service.readQueue.mockReturnValueOnce(hold.promise);
        popup.open('vpn-1', 'orders.new');
        popup.close();
        service.readQueue.mockResolvedValue(found({ msgs: 222 }));
        popup.open('vpn-2', 'billing.events');

        hold.resolve(found({ msgs: 111111 }));
        await advance(PAGE_DELAY_MS);

        expect(body()).toContain('222');
        expect(body()).not.toContain('111,111');
        expect(el('#qmon-detail-title').textContent).toBe('billing.events');
    });

    it('drops a topic list that arrives after the popup closed', async () => {
        const hold = deferred<TopicsResult>();
        service.readTopics.mockReturnValueOnce(hold.promise);
        popup.open('vpn-1', 'orders.new');
        await advance(PAGE_DELAY_MS);
        popup.close();

        hold.resolve(topics('late/topic'));
        await flush();

        expect(body()).not.toContain('late/topic');
        expect(body()).toContain('Reading the topic subscriptions...');
    });

    it('does not read the topics when the popup closes during the pause before the read', async () => {
        popup.open('vpn-1', 'orders.new');
        await flush();

        popup.close();
        await advance(PAGE_DELAY_MS);

        expect(service.readTopics).not.toHaveBeenCalled();
    });
});

describe('queue-monitor/detail topic subscriptions', () => {
    it('reads the topics after the first poll and shows them with the time of the read', async () => {
        popup.open('vpn-1', 'orders.new');
        await flush();
        expect(body()).toContain('Reading the topic subscriptions...');
        expect(service.readTopics).not.toHaveBeenCalled();

        await advance(PAGE_DELAY_MS);

        expect(service.readTopics).toHaveBeenCalledWith('vpn-1', 'orders.new', expect.any(AbortSignal));
        expect(body()).toContain('Topic subscriptions (2)');
        expect(body()).toContain('orders/new/>');
        expect(body()).toContain('Read at 10:00:00.');
    });

    it('does not read them again while the broker\'s count stays the same', async () => {
        await openAndSettle();

        await advance(3 * POLL_INTERVAL_MS);

        expect(service.readQueue.mock.calls.length).toBeGreaterThan(2);
        expect(service.readTopics).toHaveBeenCalledTimes(1);
    });

    it('reads them again when a poll reports a different count', async () => {
        await openAndSettle();
        service.readQueue.mockResolvedValue(found({ topicCount: 3 }));
        service.readTopics.mockResolvedValue(topics('a/1', 'a/2', 'a/3'));

        await advance(POLL_INTERVAL_MS + PAGE_DELAY_MS);

        expect(service.readTopics).toHaveBeenCalledTimes(2);
        expect(body()).toContain('Topic subscriptions (3)');
        await advance(POLL_INTERVAL_MS);
        expect(service.readTopics).toHaveBeenCalledTimes(2);
    });

    it('reads them again from Refresh data, once, whatever the count', async () => {
        await openAndSettle();

        refreshButton().click();
        await advance(PAGE_DELAY_MS);
        expect(service.readTopics).toHaveBeenCalledTimes(2);

        await advance(POLL_INTERVAL_MS + PAGE_DELAY_MS);
        expect(service.readTopics).toHaveBeenCalledTimes(2);
    });

    it('does not read them again when the broker reports no count and nothing changes', async () => {
        service.readQueue.mockResolvedValue(found({ topicCount: null }));
        await openAndSettle();

        await advance(POLL_INTERVAL_MS + PAGE_DELAY_MS);

        expect(service.readTopics).toHaveBeenCalledTimes(1);
    });

    it('shows the error when the first read fails, and tries again at the next poll', async () => {
        service.readTopics.mockResolvedValueOnce({ ok: false, error: 'Error fetching subscriptions' });
        await openAndSettle();

        expect(body()).toContain('Could not read the topic subscriptions: Error fetching subscriptions');
        expect(body()).not.toContain('Reading the topic subscriptions...');
        expect(body()).toContain('1,200');

        await advance(POLL_INTERVAL_MS + PAGE_DELAY_MS);

        expect(service.readTopics).toHaveBeenCalledTimes(2);
        expect(body()).toContain('orders/new/>');
        expect(body()).not.toContain('Could not read the topic subscriptions');
    });

    it('keeps the previous list when a later read fails', async () => {
        await openAndSettle();
        service.readTopics.mockResolvedValueOnce({ ok: false, error: 'SEMP Not Connected' });

        refreshButton().click();
        await advance(PAGE_DELAY_MS);

        expect(body()).toContain('orders/new/>');
        expect(body()).toContain('Read at 10:00:00.');
        expect(body()).toContain('Could not read the topic subscriptions: SEMP Not Connected');
    });
});

describe('queue-monitor/detail results', () => {
    it('says the queue is not on the broker, stops polling and stays open', async () => {
        service.readQueue.mockResolvedValue({ kind: 'missing' });
        popup.open('vpn-1', 'orders.new');
        await flush();

        expect(body()).toBe('This queue is not on the broker. It may have been deleted, or you may not have access to it.');
        expect(status()).toBe('');
        expect(refreshButton().disabled).toBe(true);
        expect(dialog().open).toBe(true);
        expect(onClose).not.toHaveBeenCalled();

        await advance(10 * POLL_INTERVAL_MS);
        expect(service.readQueue).toHaveBeenCalledTimes(1);
        expect(service.readTopics).not.toHaveBeenCalled();

        popup.close();
        expect(onClose).toHaveBeenCalledTimes(1);
    });

    it('replaces the values with the message when a queue that was read goes missing', async () => {
        await openAndSettle();
        service.readQueue.mockResolvedValue({ kind: 'missing' });

        refreshButton().click();
        await flush();

        expect(body()).toContain('This queue is not on the broker.');
        expect(body()).not.toContain('1,200');
    });

    it('shows a failed first read in the status line and carries on polling', async () => {
        service.readQueue.mockResolvedValueOnce({ kind: 'error', error: 'SEMP Not Connected' });
        popup.open('vpn-1', 'orders.new');
        await flush();

        expect(status()).toBe('Could not read the queue: SEMP Not ConnectedNext poll in 30 s.');
        expect(el('#qmon-detail-status .qmon-error').textContent).toBe('Could not read the queue: SEMP Not Connected');
        expect(body()).toBe('Reading the queue...');
        expect(refreshButton().disabled).toBe(false);

        await advance(POLL_INTERVAL_MS + PAGE_DELAY_MS);

        expect(service.readQueue).toHaveBeenCalledTimes(2);
        expect(body()).toContain('1,200');
        expect(el('#qmon-detail-status').querySelector('.qmon-error')).toBeNull();
        expect(status()).toBe('Updated 10:00:30. Next poll in 30 s.');
    });

    it('keeps the last values on screen when a later read fails', async () => {
        await openAndSettle();
        service.readQueue.mockResolvedValueOnce({ kind: 'error', error: 'Error fetching the queue' });

        await advance(POLL_INTERVAL_MS);

        expect(body()).toContain('1,200');
        expect(body()).toContain('Consumers (2)');
        expect(el('#qmon-detail-status .qmon-error').textContent).toBe('Could not read the queue: Error fetching the queue');
        expect(service.readTopics).toHaveBeenCalledTimes(1);

        await advance(POLL_INTERVAL_MS);
        expect(service.readQueue).toHaveBeenCalledTimes(3);
    });

    it('writes a hostile error as text', async () => {
        service.readQueue.mockResolvedValueOnce({ kind: 'error', error: '<img src=x onerror=alert(1)>' });
        popup.open('vpn-1', 'orders.new');
        await flush();

        expect(dialog().querySelector('img')).toBeNull();
        expect(el('#qmon-detail-status .qmon-error').textContent).toBe('Could not read the queue: <img src=x onerror=alert(1)>');
    });
});
