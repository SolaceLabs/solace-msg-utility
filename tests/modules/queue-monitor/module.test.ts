import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { QueueMonitorModule, POLL_INTERVAL_MS, IDLE_PAUSE_MS } from '../../../src/modules/queue-monitor/module';
import type { TargetResult } from '../../../src/modules/queue-monitor/service';
import { COLUMNS_STORAGE_KEY, FIT_STORAGE_KEY } from '../../../src/modules/queue-monitor/prefs';
import { CHOOSABLE_COLUMNS, DEFAULT_COLUMNS, GROUPS } from '../../../src/modules/queue-monitor/table';
import type { QueueRow } from '../../../src/modules/queue-monitor/parse';
import { PAGE_DELAY_MS } from '../../../src/core/services/semp-discovery';
import { INPUT_DEBOUNCE_MS } from '../../../src/core/timing';
import { showToast } from '../../../src/core/toast';
import { queueFilterProblem } from '../../../src/core/utils';
import { required } from '../../../src/core/dom';
import { logger } from '../../../src/core/logger';
import { createEventBus } from '../../../src/core/event-bus';
import type { AppState, EventBus, ManagedSession } from '../../../src/core/types';
import { loadModuleDOM } from '../../helpers/loadModuleDOM';
import { completeContext } from '../../helpers/appContext';
import { makeDetail, makeRow } from './fixtures';

/**
 * The real service is replaced by scripted calls, so each test decides
 * what the broker answers and when. `nameGlob`, `pollTargets` and the
 * constants stay real.
 */
const svc = vi.hoisted(() => ({ listVpns: vi.fn(), pollTarget: vi.fn(), readQueue: vi.fn(), readTopics: vi.fn() }));
vi.mock('../../../src/modules/queue-monitor/service', async (importOriginal) => {
    const real = await importOriginal<typeof import('../../../src/modules/queue-monitor/service')>();
    return {
        ...real,
        createService: () => ({ listVpns: svc.listVpns, pollTarget: svc.pollTarget, readQueue: svc.readQueue, readTopics: svc.readTopics }),
    };
});
vi.mock('../../../src/core/toast', () => ({ showToast: vi.fn() }));

const VPNS = ['vpn-1', 'vpn-2', 'vpn-3'];

const MANAGED: ManagedSession = {
    admin: false, username: 'u', broker: 'b1', vpns: VPNS, modules: ['queue-monitor'],
    operate: [{ brokers: 'b1', msgVpns: '*', queues: '*' }], readOnly: [],
};

let table: QueueRow[];

function baseRows(): QueueRow[] {
    return [
        makeRow({ vpn: 'vpn-1', queue: 'orders.new', msgs: 100 }),
        makeRow({ vpn: 'vpn-1', queue: 'billing.events', msgs: 5 }),
        makeRow({ vpn: 'vpn-2', queue: 'orders.new', msgs: 300 }),
        makeRow({ vpn: 'vpn-3', queue: 'audit.trail', msgs: 0 }),
    ];
}

/** What the scripted broker answers for one target: the rows of `table` that fit. */
function answer(vpn: string): TargetResult {
    return { ok: true, rows: table.filter(r => vpn === '*' || r.vpn === vpn).map(r => ({ ...r })) };
}

function deferred<T>() {
    let resolve!: (value: T) => void;
    const promise = new Promise<T>(r => { resolve = r; });
    return { promise, resolve };
}

const flush = () => vi.advanceTimersByTimeAsync(0);
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

const el = <T extends HTMLElement = HTMLElement>(c: HTMLElement, selector: string): T => required<T>(c, selector);

interface Setup { container: HTMLElement; eventBus: EventBus }

async function setup(overrides: Partial<AppState> = {}): Promise<Setup> {
    const container = loadModuleDOM('queue-monitor');
    const eventBus = createEventBus();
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
    const ctx = completeContext({
        container, appState, eventBus,
        setState: vi.fn(), loadSelf: vi.fn(), sempFetch: vi.fn(), copyToClipboard: vi.fn(),
    });
    await QueueMonitorModule.install(ctx);
    return { container, eventBus };
}

function activate(eventBus: EventBus, id: string = 'queue-monitor'): void {
    eventBus.emit('app:module-activated', { id, previous: null });
}

function connect(eventBus: EventBus, value: boolean): void {
    eventBus.emit('app:state-change', { key: 'isSempConnected', value });
}

/** Turn the Auto-refresh switch on or off, as a click on it does. */
function setAuto(c: HTMLElement, on: boolean): void {
    const box = el<HTMLInputElement>(c, '#qmon-auto');
    box.checked = on;
    box.dispatchEvent(new Event('change', { bubbles: true }));
}

/** The switch's state: whether it is ticked, and the word beside it. */
const autoShown = (c: HTMLElement): [boolean, string | null] =>
    [el<HTMLInputElement>(c, '#qmon-auto').checked, el(c, '#qmon-auto-state').textContent];

/** Install, put the view on screen, turn Auto-refresh on and let the first poll finish. */
async function start(overrides: Partial<AppState> = {}): Promise<Setup> {
    const s = await setup(overrides);
    activate(s.eventBus);
    setAuto(s.container, true);
    await flush();
    return s;
}

/** `vpn/queue` of each table row, in table order. */
function names(c: HTMLElement): string[] {
    return [...c.querySelectorAll('#qmon-body tr:not(.qmon-empty)')]
        .map(tr => [...tr.children].slice(0, 2).map(td => td.textContent).join('/'));
}

function rowCells(c: HTMLElement, vpn: string, queue: string): Element[] {
    const tr = [...c.querySelectorAll('#qmon-body tr')].find(r => r.children[0].textContent === vpn && r.children[1].textContent === queue);
    return [...(tr as Element).children];
}

const status = (c: HTMLElement): string => el(c, '#qmon-status').textContent as string;
const count = (c: HTMLElement): string => el(c, '#qmon-count').textContent as string;
const bodyText = (c: HTMLElement): string => el(c, '#qmon-body').textContent as string;
const heads = (c: HTMLElement): (string | null)[] => [...c.querySelectorAll('#qmon-head th[data-col]')].map(th => th.getAttribute('data-col'));
const isHidden = (e: Element): boolean => e.classList.contains('hidden');

function check(box: HTMLInputElement, checked: boolean): void {
    box.checked = checked;
    box.dispatchEvent(new Event('change', { bubbles: true }));
}

function tickVpn(c: HTMLElement, vpn: string, checked: boolean): void {
    check(el<HTMLInputElement>(c, `#qmon-pop-vpns input[value="${vpn}"]`), checked);
}

function tickColumn(c: HTMLElement, id: string, checked: boolean): void {
    check(el<HTMLInputElement>(c, `#qmon-pop-columns input[value="${id}"]`), checked);
}

function type(input: HTMLInputElement, text: string): void {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
}

/** A poll that takes `ms` to answer, once. */
function slowOnce(ms: number): void {
    svc.pollTarget.mockImplementationOnce(async () => {
        await new Promise(r => setTimeout(r, ms));
        return answer('*');
    });
}

const calledTargets = (): string[] => svc.pollTarget.mock.calls.map(c => c[0]);

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 0, 1, 10, 0, 0));
    localStorage.clear();
    table = baseRows();
    svc.listVpns.mockReset();
    svc.pollTarget.mockReset();
    svc.readQueue.mockReset();
    svc.readTopics.mockReset();
    svc.readQueue.mockResolvedValue({ kind: 'found', detail: makeDetail() });
    svc.readTopics.mockResolvedValue({ ok: true, topics: ['orders/new/>'] });
    svc.listVpns.mockResolvedValue({ ok: true, vpns: VPNS });
    svc.pollTarget.mockImplementation(async (vpn: string) => answer(vpn));
    vi.mocked(showToast).mockClear();
});

afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    document.body.innerHTML = '';
});

describe('QueueMonitorModule visibility', () => {
    it('shows the gate and hides the monitor while SEMP is not connected', async () => {
        const { container } = await setup({ isSempConnected: false });
        expect(isHidden(el(container, '#qmon-gate'))).toBe(false);
        expect(isHidden(el(container, '#qmon-card'))).toBe(true);
    });

    it('shows the monitor and hides the gate while SEMP is connected', async () => {
        const { container } = await setup();
        expect(isHidden(el(container, '#qmon-gate'))).toBe(true);
        expect(isHidden(el(container, '#qmon-card'))).toBe(false);
    });

    it('follows SEMP connecting and disconnecting, and ignores other state changes', async () => {
        const { container, eventBus } = await setup({ isSempConnected: false });

        eventBus.emit('app:state-change', { key: 'isConnected', value: true });
        expect(isHidden(el(container, '#qmon-card'))).toBe(true);

        connect(eventBus, true);
        expect(isHidden(el(container, '#qmon-gate'))).toBe(true);
        expect(isHidden(el(container, '#qmon-card'))).toBe(false);

        connect(eventBus, false);
        expect(isHidden(el(container, '#qmon-gate'))).toBe(false);
        expect(isHidden(el(container, '#qmon-card'))).toBe(true);
    });
});

describe('QueueMonitorModule polling', () => {
    it('polls nothing until the view is on screen', async () => {
        await setup();
        await advance(2 * POLL_INTERVAL_MS);
        expect(svc.listVpns).not.toHaveBeenCalled();
        expect(svc.pollTarget).not.toHaveBeenCalled();
    });

    it('reads nothing on arrival, before or after SEMP connects, while Auto-refresh is off', async () => {
        const { container, eventBus } = await setup({ isSempConnected: false });
        activate(eventBus);
        connect(eventBus, true);
        await advance(2 * POLL_INTERVAL_MS);

        expect(svc.listVpns).not.toHaveBeenCalled();
        expect(svc.pollTarget).not.toHaveBeenCalled();
        expect(autoShown(container)).toEqual([false, 'Off']);
        expect(status(container)).toBe('');
        expect(bodyText(container)).toBe('No queues have been read yet.');
    });

    it('lists the VPNs and polls them all with one request when Auto-refresh is turned on', async () => {
        const { container } = await start();

        expect(autoShown(container)).toEqual([true, 'On']);
        expect(svc.listVpns).toHaveBeenCalledTimes(1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(svc.pollTarget).toHaveBeenCalledWith('*', '', expect.any(AbortSignal));
        expect(names(container)).toEqual(['vpn-1/billing.events', 'vpn-1/orders.new', 'vpn-2/orders.new', 'vpn-3/audit.trail']);
        expect(count(container)).toBe('4 queues');
    });

    it('counts down to the next poll once a second', async () => {
        const { container } = await start();
        expect(status(container)).toBe('Updated 10:00:00. Next poll in 30 s.');
        await advance(3000);
        expect(status(container)).toBe('Updated 10:00:00. Next poll in 27 s.');
    });

    it('shows the spinner and the progress, and disables Refresh data, while a poll runs', async () => {
        const hold = deferred<TargetResult>();
        svc.pollTarget.mockReturnValueOnce(hold.promise);
        const { container } = await start();

        expect(status(container)).toBe('Polling all VPNs...');
        expect(container.querySelector('#qmon-status .spinner-sm')).not.toBeNull();
        expect(el<HTMLButtonElement>(container, '#btn-qmon-refresh').disabled).toBe(true);

        hold.resolve(answer('*'));
        await flush();
        expect(el<HTMLButtonElement>(container, '#btn-qmon-refresh').disabled).toBe(false);
        expect(status(container)).toBe('Updated 10:00:00. Next poll in 30 s.');
    });

    it('starts the next automatic poll 30 s after the previous one ends', async () => {
        slowOnce(10_000);
        const { container } = await start();
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);

        await advance(10_000);
        expect(status(container)).toBe('Updated 10:00:10. Next poll in 30 s.');
        await advance(POLL_INTERVAL_MS - 1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        await advance(1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
    });

    it('starts no second poll from Refresh data during a poll, and polls at once after one', async () => {
        slowOnce(10_000);
        const { container } = await start();
        const refresh = el<HTMLButtonElement>(container, '#btn-qmon-refresh');

        refresh.click();
        await flush();
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);

        await advance(10_000);
        await advance(12_000);
        refresh.click();
        await flush();
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);

        await advance(POLL_INTERVAL_MS - 1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
        await advance(1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(3);
    });

    it('stops when Auto-refresh is turned off, aborting a poll in flight, and keeps the rows it read', async () => {
        const { container } = await start();
        slowOnce(10_000);
        await advance(POLL_INTERVAL_MS);
        const signal = svc.pollTarget.mock.calls[1][2] as AbortSignal;

        setAuto(container, false);
        await advance(10 * POLL_INTERVAL_MS);

        expect(signal.aborted).toBe(true);
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
        expect(autoShown(container)).toEqual([false, 'Off']);
        expect(status(container)).toBe('Updated 10:00:00.');
        expect(names(container)).toHaveLength(4);
    });

    it('reads once on Refresh data while Auto-refresh is off, and nothing after', async () => {
        const hold = deferred<TargetResult>();
        svc.pollTarget.mockReturnValueOnce(hold.promise);
        const { container, eventBus } = await setup();
        activate(eventBus);

        el<HTMLButtonElement>(container, '#btn-qmon-refresh').click();
        await flush();
        expect(status(container)).toBe('Polling all VPNs...');
        expect(el<HTMLButtonElement>(container, '#btn-qmon-refresh').disabled).toBe(true);

        hold.resolve(answer('*'));
        await flush();
        expect(names(container)).toHaveLength(4);
        expect(status(container)).toBe('Updated 10:00:00.');
        expect(el<HTMLButtonElement>(container, '#btn-qmon-refresh').disabled).toBe(false);
        expect(autoShown(container)).toEqual([false, 'Off']);

        await advance(10 * POLL_INTERVAL_MS);
        expect(svc.listVpns).toHaveBeenCalledTimes(1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
    });

    it('turns Auto-refresh off when the view is left, and reads nothing on the way back until it is turned on', async () => {
        const { container, eventBus } = await start();

        activate(eventBus, 'queue-subscription-explorer');
        await advance(10 * POLL_INTERVAL_MS);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(autoShown(container)).toEqual([false, 'Off']);
        expect(status(container)).toBe('Updated 10:00:00.');

        activate(eventBus);
        await advance(10 * POLL_INTERVAL_MS);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);

        setAuto(container, true);
        await flush();
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
    });

    it('stops polling, turns Auto-refresh off and forgets what it read when SEMP disconnects', async () => {
        const { container, eventBus } = await start();

        connect(eventBus, false);
        await advance(10 * POLL_INTERVAL_MS);

        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(autoShown(container)).toEqual([false, 'Off']);
        expect(status(container)).toBe('');
        expect(names(container)).toEqual([]);
        expect(count(container)).toBe('0 queues');
    });

    it('stays off after a reconnect, then lists the VPNs again and clears the warning of the old session', async () => {
        svc.listVpns.mockResolvedValueOnce({ ok: false, error: 'boom' });
        const { container, eventBus } = await start();
        expect(isHidden(el(container, '#qmon-warning'))).toBe(false);

        connect(eventBus, false);
        expect(isHidden(el(container, '#qmon-warning'))).toBe(true);

        connect(eventBus, true);
        await flush();
        expect(svc.listVpns).toHaveBeenCalledTimes(1);

        setAuto(container, true);
        await flush();
        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        expect(names(container)).toHaveLength(4);
    });

    it('changes nothing when a poll in flight finishes after the view was left', async () => {
        const hold = deferred<TargetResult>();
        svc.pollTarget.mockReturnValueOnce(hold.promise);
        const { container, eventBus } = await start();

        activate(eventBus, 'queue-subscription-explorer');
        hold.resolve(answer('*'));
        await flush();

        expect(names(container)).toEqual([]);
        expect(count(container)).toBe('0 queues');
        expect(status(container)).toBe('');
    });

    it('does not ask for queues when the view is left before the VPN list arrives', async () => {
        const hold = deferred<{ ok: true; vpns: string[] }>();
        svc.listVpns.mockReturnValueOnce(hold.promise);
        const { eventBus } = await start();

        activate(eventBus, 'queue-subscription-explorer');
        hold.resolve({ ok: true, vpns: VPNS });
        await flush();

        expect(svc.pollTarget).not.toHaveBeenCalled();
    });

    it('drops a poll that is between two VPNs when the view is left', async () => {
        const { container, eventBus } = await start({ managed: MANAGED });
        await advance(100);
        expect(calledTargets()).toEqual(['vpn-1']);

        activate(eventBus, 'queue-subscription-explorer');
        await advance(5000);

        expect(calledTargets()).toEqual(['vpn-1']);
        expect(names(container)).toEqual([]);
    });
});

describe('QueueMonitorModule idle pause', () => {
    it.each(['keydown', 'pointerdown', 'wheel'])('pauses after five idle minutes and carries on at a %s in the view', async (eventType) => {
        const { container } = await start();

        await advance(IDLE_PAUSE_MS);
        const polls = svc.pollTarget.mock.calls.length;
        expect(el(container, '#qmon-status .badge').textContent).toBe('Paused');
        expect(status(container)).toContain('No activity for 5 minutes. Use the page or press Refresh data to carry on.');

        await advance(120_000);
        expect(svc.pollTarget).toHaveBeenCalledTimes(polls);

        container.dispatchEvent(new Event(eventType, { bubbles: true }));
        await flush();
        expect(svc.pollTarget).toHaveBeenCalledTimes(polls + 1);
    });

    it('carries on from Refresh data when paused', async () => {
        const { container } = await start();
        await advance(IDLE_PAUSE_MS);
        const polls = svc.pollTarget.mock.calls.length;

        el<HTMLButtonElement>(container, '#btn-qmon-refresh').click();
        await flush();

        expect(svc.pollTarget).toHaveBeenCalledTimes(polls + 1);
    });
});

describe('QueueMonitorModule failures', () => {
    it('shows a failed VPN list as a warning, toasts it, and tries again at the next poll', async () => {
        svc.listVpns.mockResolvedValueOnce({ ok: false, error: 'boom' });
        const { container } = await start();

        expect(el(container, '#qmon-warning').textContent).toBe('Could not list the VPNs: boom');
        expect(isHidden(el(container, '#qmon-warning'))).toBe(false);
        expect(showToast).toHaveBeenCalledTimes(1);
        expect(showToast).toHaveBeenCalledWith('Could not list the VPNs: boom', 'error');
        expect(svc.pollTarget).not.toHaveBeenCalled();
        expect(status(container)).toBe('Next poll in 30 s.');

        await advance(POLL_INTERVAL_MS);
        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        expect(names(container)).toHaveLength(4);
        expect(isHidden(el(container, '#qmon-warning'))).toBe(true);
        expect(showToast).toHaveBeenCalledTimes(1);
    });

    it('shows a failed single request for all VPNs with the error', async () => {
        svc.pollTarget.mockResolvedValueOnce({ ok: false, error: 'Error fetching queues (HTTP 500 Server Error)' });
        const { container } = await start();

        expect(el(container, '#qmon-warning').textContent).toBe('Could not read the queues: Error fetching queues (HTTP 500 Server Error)');
        expect(names(container)).toEqual([]);
    });

    it('leaves out a failed VPN, keeps the others, and toasts once while the failure lasts', async () => {
        let fail = true;
        svc.pollTarget.mockImplementation(async (vpn: string) => (fail && vpn === 'vpn-2' ? { ok: false, error: 'HTTP 503' } : answer(vpn)));
        const { container } = await start({ managed: MANAGED });
        await advance(1000);

        const message = 'vpn-2: HTTP 503. Its queues are left out until a poll succeeds.';
        expect(el(container, '#qmon-warning').textContent).toBe(message);
        expect(names(container)).toEqual(['vpn-1/billing.events', 'vpn-1/orders.new', 'vpn-3/audit.trail']);
        expect(showToast).toHaveBeenCalledTimes(1);
        expect(showToast).toHaveBeenCalledWith(message, 'error');

        await advance(31_000);
        expect(el(container, '#qmon-warning').textContent).toBe(message);
        expect(showToast).toHaveBeenCalledTimes(1);

        fail = false;
        await advance(31_000);
        expect(isHidden(el(container, '#qmon-warning'))).toBe(true);
        expect(names(container)).toHaveLength(4);

        fail = true;
        await advance(31_000);
        expect(showToast).toHaveBeenCalledTimes(2);
    });
});

describe('QueueMonitorModule failures: a poll that read nothing', () => {
    it('keeps the last table, its time and the rise and fall baseline when every read fails', async () => {
        const { container } = await start();
        const before = names(container);
        svc.pollTarget.mockResolvedValueOnce({ ok: false, error: 'timed out' });
        await advance(POLL_INTERVAL_MS);

        expect(el(container, '#qmon-warning').textContent).toBe('Could not read the queues: timed out');
        expect(names(container)).toEqual(before);
        expect(count(container)).toBe('4 queues');
        expect(status(container)).toBe('Updated 10:00:00. Next poll in 30 s.');

        table[0].msgs = 150;
        await advance(POLL_INTERVAL_MS);
        expect(isHidden(el(container, '#qmon-warning'))).toBe(true);
        expect(status(container)).toBe('Updated 10:01:00. Next poll in 30 s.');
        expect(rowCells(container, 'vpn-1', 'orders.new')[2].getAttribute('title')).toBe('Rose by 50 since the last poll');
    });

    it('keeps the table when every ticked VPN fails, one by one', async () => {
        const { container } = await start({ managed: MANAGED });
        await advance(1000);
        svc.pollTarget.mockImplementation(async () => ({ ok: false, error: 'HTTP 503' }));
        await advance(POLL_INTERVAL_MS + 3 * PAGE_DELAY_MS);

        expect(names(container)).toHaveLength(4);
        expect(el(container, '#qmon-warning').textContent).toContain('vpn-3: HTTP 503');
    });

    it('logs the outage once when it starts and once when a poll succeeds again, and nothing in between', async () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
        const info = vi.spyOn(logger, 'info').mockImplementation(() => {});
        let fail = true;
        svc.pollTarget.mockImplementation(async (vpn: string) => (fail ? { ok: false, error: 'HTTP 503' } : answer(vpn)));
        await start();

        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith('[QueueMonitor] Queue poll failed: Could not read the queues: HTTP 503');
        await advance(2 * POLL_INTERVAL_MS);
        expect(warn).toHaveBeenCalledTimes(1);
        expect(info).not.toHaveBeenCalledWith('[QueueMonitor] Queue polls have recovered.');

        fail = false;
        await advance(POLL_INTERVAL_MS);
        expect(info).toHaveBeenCalledWith('[QueueMonitor] Queue polls have recovered.');
        await advance(POLL_INTERVAL_MS);
        expect(info.mock.calls.filter(c => String(c[0]).includes('recovered'))).toHaveLength(1);
        warn.mockRestore();
        info.mockRestore();
    });

    it('names every failure in the one line logged when an outage starts', async () => {
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
        svc.pollTarget.mockImplementation(async (vpn: string) => (vpn === 'vpn-1' || vpn === 'vpn-3' ? { ok: false, error: 'HTTP 503' } : answer(vpn)));
        await start({ managed: MANAGED });
        await advance(1000);

        expect(warn).toHaveBeenCalledTimes(1);
        expect(warn).toHaveBeenCalledWith('[QueueMonitor] Queue poll failed: '
            + 'vpn-1: HTTP 503. Its queues are left out until a poll succeeds.; '
            + 'vpn-3: HTTP 503. Its queues are left out until a poll succeeds.');
        warn.mockRestore();
    });

    it('logs a poll that throws, shows it in the warning and carries on with the next poll', async () => {
        const error = vi.spyOn(logger, 'error').mockImplementation(() => {});
        const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
        const fault = new Error('render choked');
        const { container } = await start();
        svc.pollTarget.mockImplementationOnce(() => { throw fault; });
        await advance(POLL_INTERVAL_MS);

        expect(error).toHaveBeenCalledTimes(1);
        expect(error).toHaveBeenCalledWith('[QueueMonitor] Queue poll threw', fault);
        expect(el(container, '#qmon-warning').textContent).toBe('The poll failed: render choked');
        expect(showToast).toHaveBeenCalledWith('The poll failed: render choked', 'error');
        expect(status(container)).toBe('Updated 10:00:00. Next poll in 30 s.');

        await advance(POLL_INTERVAL_MS);
        expect(isHidden(el(container, '#qmon-warning'))).toBe(true);
        error.mockRestore();
        warn.mockRestore();
    });
});

describe('QueueMonitorModule Refresh data lists the VPNs again', () => {
    const refresh = async (c: HTMLElement): Promise<void> => {
        el<HTMLButtonElement>(c, '#btn-qmon-refresh').click();
        await flush();
    };
    const vpnBoxes = (c: HTMLElement): string[] =>
        [...c.querySelectorAll<HTMLInputElement>('#qmon-pop-vpns input[value]')].map(b => `${b.value}:${b.checked}`);

    it('shows a new VPN, ticked, and keeps polling every VPN with one request when all were ticked', async () => {
        const { container } = await start();
        svc.listVpns.mockResolvedValueOnce({ ok: true, vpns: [...VPNS, 'vpn-4'] });
        await refresh(container);

        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        expect(vpnBoxes(container)).toEqual(['vpn-1:true', 'vpn-2:true', 'vpn-3:true', 'vpn-4:true']);
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs (4)');
        expect(svc.pollTarget).toHaveBeenLastCalledWith('*', '', expect.any(AbortSignal));
    });

    it('leaves a new VPN unticked, and keeps the other ticks, when some VPNs were unticked', async () => {
        const { container } = await start();
        tickVpn(container, 'vpn-3', false);
        await advance(INPUT_DEBOUNCE_MS + 1000);
        svc.listVpns.mockResolvedValueOnce({ ok: true, vpns: [...VPNS, 'vpn-4'] });
        svc.pollTarget.mockClear();
        await refresh(container);
        await advance(PAGE_DELAY_MS);

        expect(vpnBoxes(container)).toEqual(['vpn-1:true', 'vpn-2:true', 'vpn-3:false', 'vpn-4:false']);
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('vpn-1, vpn-2');
        expect(calledTargets()).toEqual(['vpn-1', 'vpn-2']);
    });

    it('drops a VPN that is gone, ticked or not', async () => {
        const { container } = await start();
        svc.listVpns.mockResolvedValueOnce({ ok: true, vpns: ['vpn-1', 'vpn-2'] });
        await refresh(container);
        expect(vpnBoxes(container)).toEqual(['vpn-1:true', 'vpn-2:true']);
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs (2)');

        tickVpn(container, 'vpn-2', false);
        await advance(INPUT_DEBOUNCE_MS + 1000);
        svc.listVpns.mockResolvedValueOnce({ ok: true, vpns: ['vpn-1', 'vpn-5'] });
        await refresh(container);
        expect(vpnBoxes(container)).toEqual(['vpn-1:true', 'vpn-5:false']);
    });

    it('lists the VPNs once for each press of Refresh data, and not for the Auto-refresh polls between', async () => {
        const { container } = await start();
        await advance(3 * POLL_INTERVAL_MS);
        expect(svc.listVpns).toHaveBeenCalledTimes(1);

        await refresh(container);
        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        await advance(3 * POLL_INTERVAL_MS);
        expect(svc.listVpns).toHaveBeenCalledTimes(2);
    });

    it('lists them again on a read of its own while Auto-refresh is off', async () => {
        const { container, eventBus } = await setup();
        activate(eventBus);
        await refresh(container);
        svc.listVpns.mockResolvedValueOnce({ ok: true, vpns: [...VPNS, 'vpn-4'] });
        await refresh(container);

        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        expect(vpnBoxes(container)).toContain('vpn-4:true');
    });

    it('keeps the list it has, warns, and tries again on the next read when the new list fails', async () => {
        const { container } = await start();
        svc.listVpns.mockResolvedValueOnce({ ok: false, error: 'boom' });
        await refresh(container);

        expect(el(container, '#qmon-warning').textContent).toBe('Could not list the VPNs: boom');
        expect(vpnBoxes(container)).toEqual(['vpn-1:true', 'vpn-2:true', 'vpn-3:true']);

        await advance(POLL_INTERVAL_MS);
        expect(svc.listVpns).toHaveBeenCalledTimes(3);
        expect(isHidden(el(container, '#qmon-warning'))).toBe(true);
    });
});

describe('QueueMonitorModule VPN choice', () => {
    it('polls the chosen VPNs one by one, with the progress, once the choice settles', async () => {
        const hold = deferred<TargetResult>();
        const { container } = await start();
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs (3)');
        el(container, '#btn-qmon-vpns').click();
        svc.pollTarget.mockImplementation(async (vpn: string) => (vpn === 'vpn-2' ? hold.promise : answer(vpn)));

        tickVpn(container, 'vpn-3', false);
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('vpn-1, vpn-2');
        expect(el<HTMLInputElement>(container, '#qmon-pop-vpns input[data-vpn-all]').checked).toBe(false);
        await advance(INPUT_DEBOUNCE_MS - 1);
        expect(calledTargets()).toEqual(['*']);

        await advance(1);
        expect(calledTargets()).toEqual(['*', 'vpn-1']);
        await advance(PAGE_DELAY_MS);
        expect(calledTargets()).toEqual(['*', 'vpn-1', 'vpn-2']);
        expect(status(container)).toBe('Polling vpn-2 (2 of 2)...');

        hold.resolve(answer('vpn-2'));
        await flush();
        expect(names(container)).toEqual(['vpn-1/billing.events', 'vpn-1/orders.new', 'vpn-2/orders.new']);
        expect(count(container)).toBe('3 queues');
    });

    it('describes the choice on the button and keeps the tick boxes in step', async () => {
        svc.listVpns.mockResolvedValue({ ok: true, vpns: [...VPNS, 'vpn-4'] });
        const { container } = await start();
        const button = el(container, '#btn-qmon-vpns');
        const all = el<HTMLInputElement>(container, '#qmon-pop-vpns input[data-vpn-all]');

        tickVpn(container, 'vpn-4', false);
        expect(button.textContent).toBe('3 of 4 VPNs');
        tickVpn(container, 'vpn-3', false);
        expect(button.textContent).toBe('vpn-1, vpn-2');
        check(all, false);
        expect(button.textContent).toBe('No VPN selected');
        expect(container.querySelectorAll('#qmon-pop-vpns input:checked')).toHaveLength(0);
        tickVpn(container, 'vpn-2', true);
        expect(button.textContent).toBe('vpn-2');
        check(all, true);
        expect(button.textContent).toBe('All VPNs (4)');
        expect(container.querySelectorAll('#qmon-pop-vpns input:checked')).toHaveLength(5);
    });

    it('writes a VPN name into the list as text', async () => {
        svc.listVpns.mockResolvedValue({ ok: true, vpns: ['<i>x</i>'] });
        const { container } = await start();

        expect(container.querySelector('#qmon-pop-vpns i')).toBeNull();
        expect(el(container, '#qmon-pop-vpns').textContent).toContain('<i>x</i>');
    });

    it('tells that the list loads with the first poll until it has loaded', async () => {
        const hold = deferred<{ ok: true; vpns: string[] }>();
        svc.listVpns.mockReturnValueOnce(hold.promise);
        const { container } = await start();

        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs');
        expect(el(container, '#qmon-pop-vpns').textContent).toBe('The VPN list loads with the first poll.');

        hold.resolve({ ok: true, vpns: VPNS });
        await flush();
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs (3)');
        expect(container.querySelectorAll('#qmon-pop-vpns input')).toHaveLength(4);
    });

    it('never asks for every VPN at once in a managed session', async () => {
        await start({ managed: MANAGED });
        await advance(1000);

        expect(calledTargets()).toEqual(['vpn-1', 'vpn-2', 'vpn-3']);
    });

    it('says no VPN is selected, and polls nothing, when every box is cleared', async () => {
        const { container } = await start();

        check(el<HTMLInputElement>(container, '#qmon-pop-vpns input[data-vpn-all]'), false);
        await advance(INPUT_DEBOUNCE_MS);

        expect(bodyText(container)).toBe('No VPN is selected.');
        expect(count(container)).toBe('0 queues');
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
    });

    it('loads the VPN list again, and selects every VPN, when permissions change', async () => {
        const { container, eventBus } = await start();
        tickVpn(container, 'vpn-3', false);
        await advance(INPUT_DEBOUNCE_MS);
        expect(svc.listVpns).toHaveBeenCalledTimes(1);

        eventBus.emit('rbac:changed');
        await flush();

        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        expect(svc.pollTarget).toHaveBeenLastCalledWith('*', '', expect.any(AbortSignal));
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs (3)');
    });

    it('forgets the rows and the VPN list, reading nothing, when permissions change while Auto-refresh is off', async () => {
        const { container, eventBus } = await start();
        setAuto(container, false);

        eventBus.emit('rbac:changed');
        await advance(10 * POLL_INTERVAL_MS);

        expect(svc.listVpns).toHaveBeenCalledTimes(1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(names(container)).toEqual([]);
        expect(bodyText(container)).toBe('No queues have been read yet.');
        expect(el(container, '#btn-qmon-vpns').textContent).toBe('All VPNs');
        expect(status(container)).toBe('');
    });

    it('reads nothing for a new VPN or name choice while Auto-refresh is off; the next read uses it', async () => {
        const { container } = await start();
        setAuto(container, false);

        tickVpn(container, 'vpn-3', false);
        type(el<HTMLInputElement>(container, '#qmon-name'), 'orders');
        await advance(10 * POLL_INTERVAL_MS);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);

        el<HTMLButtonElement>(container, '#btn-qmon-refresh').click();
        await advance(1000);
        expect(calledTargets()).toEqual(['*', 'vpn-1', 'vpn-2']);
        expect(svc.pollTarget).toHaveBeenLastCalledWith('vpn-2', 'orders', expect.any(AbortSignal));
    });
});

describe('QueueMonitorModule queue name', () => {
    it('marks a refused name with the problem, keeps the filter in force and polls nothing', async () => {
        const { container } = await start();
        const name = el<HTMLInputElement>(container, '#qmon-name');

        type(name, 'a<b');
        await advance(2000);

        expect(name.classList.contains('is-invalid')).toBe(true);
        expect(el(container, '#qmon-name-problem').textContent).toBe(queueFilterProblem('a<b'));
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
    });

    it('clears the mark for a good name and polls with it once the typing settles', async () => {
        const { container } = await start();
        const name = el<HTMLInputElement>(container, '#qmon-name');
        type(name, 'a<b');

        type(name, ' orders ');
        expect(name.classList.contains('is-invalid')).toBe(false);
        expect(el(container, '#qmon-name-problem').textContent).toBe('');
        await advance(INPUT_DEBOUNCE_MS - 1);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        await advance(1);

        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
        expect(svc.pollTarget).toHaveBeenLastCalledWith('*', 'orders', expect.any(AbortSignal));
    });

    it('polls once for a run of keystrokes', async () => {
        const { container } = await start();
        const name = el<HTMLInputElement>(container, '#qmon-name');

        type(name, 'o');
        await advance(300);
        type(name, 'or');
        await advance(300);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        await advance(200);

        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
        expect(svc.pollTarget).toHaveBeenLastCalledWith('*', 'or', expect.any(AbortSignal));
    });
});

describe('QueueMonitorModule table', () => {
    it('marks the numbers that rose and fell since the previous poll', async () => {
        const { container } = await start();
        expect(container.querySelector('td.qmon-rose, td.qmon-fell')).toBeNull();

        table[0].msgs = 150;
        table[2].msgs = 250;
        await advance(POLL_INTERVAL_MS);

        const rose = rowCells(container, 'vpn-1', 'orders.new')[2];
        expect(rose.classList.contains('qmon-rose')).toBe(true);
        expect(rose.getAttribute('title')).toBe('Rose by 50 since the last poll');
        const fell = rowCells(container, 'vpn-2', 'orders.new')[2];
        expect(fell.classList.contains('qmon-fell')).toBe(true);
        expect(fell.getAttribute('title')).toBe('Fell by 50 since the last poll');
        expect(container.querySelectorAll('td.qmon-rose, td.qmon-fell')).toHaveLength(2);
    });

    it('sorts by a heading, flips on a second click and marks the sorted column', async () => {
        const { container } = await start();
        const th = (id: string): Element => el(container, `#qmon-head th[data-col="${id}"]`);
        expect(th('vpn').getAttribute('aria-sort')).toBe('ascending');

        el(container, '[data-sort="msgs"]').click();
        expect(th('msgs').getAttribute('aria-sort')).toBe('descending');
        expect(th('vpn').hasAttribute('aria-sort')).toBe(false);
        expect(names(container)).toEqual(['vpn-2/orders.new', 'vpn-1/orders.new', 'vpn-1/billing.events', 'vpn-3/audit.trail']);

        el(container, '[data-sort="queue"]').click();
        expect(th('queue').getAttribute('aria-sort')).toBe('ascending');
        expect(th('msgs').hasAttribute('aria-sort')).toBe(false);
        expect(names(container)).toEqual(['vpn-3/audit.trail', 'vpn-1/billing.events', 'vpn-1/orders.new', 'vpn-2/orders.new']);

        el(container, '[data-sort="queue"]').click();
        expect(th('queue').getAttribute('aria-sort')).toBe('descending');
        expect(names(container)).toEqual(['vpn-1/orders.new', 'vpn-2/orders.new', 'vpn-1/billing.events', 'vpn-3/audit.trail']);
    });

    it('keeps the sort when a click lands on a filter box instead of a heading', async () => {
        const { container } = await start();
        el(container, '[data-sort="msgs"]').click();

        el(container, '[data-filter="msgs"]').click();

        expect(el(container, '#qmon-head th[data-col="msgs"]').getAttribute('aria-sort')).toBe('descending');
    });

    it('filters the rows by a number filter, updates the count and marks an unreadable text', async () => {
        const { container } = await start();
        const msgs = el<HTMLInputElement>(container, '[data-filter="msgs"]');

        type(msgs, '>=100');
        expect(names(container)).toEqual(['vpn-1/orders.new', 'vpn-2/orders.new']);
        expect(count(container)).toBe('Showing 2 of 4 queues');
        expect(msgs.classList.contains('is-invalid')).toBe(false);

        type(msgs, 'abc');
        expect(msgs.classList.contains('is-invalid')).toBe(true);
        expect(count(container)).toBe('4 queues');

        type(msgs, '>=100');
        expect(msgs.classList.contains('is-invalid')).toBe(false);
    });

    it('filters by the status and says when no queue passes', async () => {
        const { container } = await start();
        const statusFilter = el<HTMLSelectElement>(container, '[data-filter="status"]');

        statusFilter.value = 'disabled';
        statusFilter.dispatchEvent(new Event('change', { bubbles: true }));
        expect(bodyText(container)).toBe('No queue passes the filters.');
        expect(count(container)).toBe('Showing 0 of 4 queues');

        statusFilter.value = 'incoming';
        statusFilter.dispatchEvent(new Event('change', { bubbles: true }));
        expect(names(container)).toHaveLength(4);
    });

    it('says the broker returned no queue when a poll finds none', async () => {
        table = [];
        const { container } = await start();

        expect(bodyText(container)).toBe('The broker returned no queue for this VPN choice and name.');
        expect(count(container)).toBe('0 queues');
    });

    it('writes the count with thousands separators', async () => {
        table = Array.from({ length: 1200 }, (_, i) => makeRow({ vpn: 'vpn-1', queue: `q${i}` }));
        const { container } = await start();

        expect(count(container)).toBe('1,200 queues');
    });

    it('keeps the filter boxes in place, with their text, while a poll refreshes the rows', async () => {
        const { container } = await start();
        const msgs = el<HTMLInputElement>(container, '[data-filter="msgs"]');
        type(msgs, '>=100');

        await advance(POLL_INTERVAL_MS);

        expect(el(container, '[data-filter="msgs"]')).toBe(msgs);
        expect(msgs.value).toBe('>=100');
        expect(names(container)).toEqual(['vpn-1/orders.new', 'vpn-2/orders.new']);
    });
});

describe('QueueMonitorModule columns', () => {
    it('hides and shows a column, drops the filter of a hidden column, and saves the choice', async () => {
        const { container } = await start();
        expect(heads(container)).toContain('binds');
        type(el<HTMLInputElement>(container, '[data-filter="binds"]'), '>5');
        expect(count(container)).toBe('Showing 0 of 4 queues');

        tickColumn(container, 'binds', false);
        expect(heads(container)).not.toContain('binds');
        expect(count(container)).toBe('4 queues');
        expect(JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY) as string)).not.toContain('binds');

        tickColumn(container, 'binds', true);
        expect(heads(container)).toContain('binds');
        expect(JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY) as string)).toContain('binds');
        expect(rowCells(container, 'vpn-1', 'orders.new')).toHaveLength(heads(container).length);
        await advance(1000);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
    });

    it('gives each shown column a width of its own and the table a least width to match', async () => {
        const { container } = await start();
        const cols = (): (string | null)[] => [...container.querySelectorAll('#qmon-cols col')].map(c => c.getAttribute('class'));
        const table = el<HTMLTableElement>(container, '#qmon-table');
        const usual = ['qmon-col-vpn', 'qmon-col-queue', 'qmon-col-num', 'qmon-col-num', 'qmon-col-wide', 'qmon-col-num', 'qmon-col-status'];
        expect(cols()).toEqual(usual);
        expect(table.style.minWidth).toBe('55.125rem');

        tickColumn(container, 'binds', false);
        expect(cols()).toEqual(['qmon-col-vpn', 'qmon-col-queue', 'qmon-col-num', 'qmon-col-num', 'qmon-col-wide', 'qmon-col-status']);
        expect(table.style.minWidth).toBe('47.875rem');

        el(container, '#btn-qmon-columns-reset').click();
        expect(cols()).toEqual(usual);
        expect(table.style.minWidth).toBe('55.125rem');
    });

    it('squeezes the columns into the window while Fit to window is on, and scrolls sideways again when it goes off', async () => {
        const { container } = await start();
        const table = el<HTMLTableElement>(container, '#qmon-table');
        const fit = el<HTMLInputElement>(container, '#qmon-fit');
        expect(fit.checked).toBe(false);
        expect(table.classList.contains('qmon-table-fit')).toBe(false);

        check(fit, true);
        expect(table.classList.contains('qmon-table-fit')).toBe(true);
        expect(table.style.minWidth).toBe('');
        expect(table.style.getPropertyValue('--qmon-full-rem')).toBe('55.125');
        expect(localStorage.getItem(FIT_STORAGE_KEY)).toBe('true');

        tickColumn(container, 'highWater', true);
        expect(table.style.minWidth).toBe('');
        expect(table.style.getPropertyValue('--qmon-full-rem')).toBe('62.375');

        check(fit, false);
        expect(table.classList.contains('qmon-table-fit')).toBe(false);
        expect(table.style.minWidth).toBe('62.375rem');
        expect(localStorage.getItem(FIT_STORAGE_KEY)).toBe('false');
        await advance(1000);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
    });

    it('keeps Fit to window on in a new install', async () => {
        const first = await start();
        check(el<HTMLInputElement>(first.container, '#qmon-fit'), true);

        first.container.remove();
        const second = await setup();

        expect(el<HTMLInputElement>(second.container, '#qmon-fit').checked).toBe(true);
        expect(el(second.container, '#qmon-table').classList.contains('qmon-table-fit')).toBe(true);
    });

    it('restores the saved choice in a new install', async () => {
        const first = await start();
        tickColumn(first.container, 'binds', false);
        tickColumn(first.container, 'status', false);

        // A page holds one Queue Monitor view: the first goes before the next loads.
        first.container.remove();
        const second = await setup();

        expect(heads(second.container)).not.toContain('binds');
        expect(heads(second.container)).not.toContain('status');
        expect(el<HTMLInputElement>(second.container, '#qmon-pop-columns input[value="status"]').checked).toBe(false);
    });

    it('ignores a saved column id that is not a column of the table', async () => {
        localStorage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify(['msgs', 'rx', 'avgTxBytes']));

        const { container } = await start();

        expect(heads(container)).toEqual(['vpn', 'queue', 'msgs']);
        expect(container.querySelector('#qmon-pop-columns input[value="rx"]')).toBeNull();
    });

    it('hides Highest usage until it is ticked, while its tick box is offered', async () => {
        const { container } = await start();
        expect(heads(container)).toEqual(['vpn', 'queue', ...DEFAULT_COLUMNS]);
        expect(heads(container)).not.toContain('highWater');
        expect(el<HTMLInputElement>(container, '#qmon-pop-columns input[value="highWater"]').checked).toBe(false);

        tickColumn(container, 'highWater', true);
        expect(heads(container)).toEqual(['vpn', 'queue', 'msgs', 'usage', 'highWater', 'topicCount', 'binds', 'status']);
    });

    it('offers every optional column under its group, with only the usual ones ticked', async () => {
        const { container } = await setup();

        const groups = [...container.querySelectorAll('#qmon-pop-columns .qmon-pop-group')];
        expect(groups.map(g => g.querySelector('.qmon-pop-title')!.textContent)).toEqual([...GROUPS]);
        const boxes = groups.map(g => [...g.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')]);
        expect(boxes.flat().map(b => b.value)).toEqual(CHOOSABLE_COLUMNS.map(c => c.id));
        expect(boxes.flat().filter(b => b.checked).map(b => b.value)).toEqual(DEFAULT_COLUMNS);
    });

    it('shows a chosen setting from the rows already read, and filters by it', async () => {
        table = [
            makeRow({ vpn: 'vpn-1', queue: 'orders.new', durable: true }),
            makeRow({ vpn: 'vpn-1', queue: 'temporary', durable: false }),
        ];
        const { container } = await start();

        tickColumn(container, 'durable', true);
        const cell = (queue: string): string | null => rowCells(container, 'vpn-1', queue)[heads(container).indexOf('durable')].textContent;
        expect([cell('orders.new'), cell('temporary')]).toEqual(['Yes', 'No']);

        const filter = el<HTMLSelectElement>(container, 'select[data-filter="durable"]');
        filter.value = 'no';
        filter.dispatchEvent(new Event('change', { bubbles: true }));
        expect(count(container)).toBe('Showing 1 of 2 queues');
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
    });

    it('goes back to the usual columns', async () => {
        const { container } = await start();
        tickColumn(container, 'binds', false);
        tickColumn(container, 'status', false);

        el(container, '#btn-qmon-columns-reset').click();

        expect(heads(container)).toContain('binds');
        expect(heads(container)).toContain('status');
        expect(el<HTMLInputElement>(container, '#qmon-pop-columns input[value="status"]').checked).toBe(true);
        expect(el<HTMLInputElement>(container, '#qmon-pop-columns input[value="binds"]').checked).toBe(true);
        expect((JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY) as string) as string[]).sort()).toEqual([...DEFAULT_COLUMNS].sort());
    });
});

describe('QueueMonitorModule popovers', () => {
    const isOpen = (pop: Element): boolean => !isHidden(pop);

    it('opens one popover at a time and closes it on an outside pointerdown or Escape', async () => {
        const { container } = await start();
        const btnColumns = el(container, '#btn-qmon-columns');
        const popColumns = el(container, '#qmon-pop-columns');
        const btnVpns = el(container, '#btn-qmon-vpns');
        const popVpns = el(container, '#qmon-pop-vpns');

        btnColumns.click();
        expect(isOpen(popColumns)).toBe(true);
        expect(btnColumns.getAttribute('aria-expanded')).toBe('true');
        expect(isOpen(popVpns)).toBe(false);

        btnVpns.click();
        expect(isOpen(popVpns)).toBe(true);
        expect(btnVpns.getAttribute('aria-expanded')).toBe('true');
        expect(isOpen(popColumns)).toBe(false);
        expect(btnColumns.getAttribute('aria-expanded')).toBe('false');

        popVpns.dispatchEvent(new Event('pointerdown', { bubbles: true }));
        container.dispatchEvent(new KeyboardEvent('keydown', { key: 'a', bubbles: true }));
        expect(isOpen(popVpns)).toBe(true);

        el(container, '#qmon-status').dispatchEvent(new Event('pointerdown', { bubbles: true }));
        expect(isOpen(popVpns)).toBe(false);
        expect(btnVpns.getAttribute('aria-expanded')).toBe('false');

        btnColumns.click();
        container.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        expect(isOpen(popColumns)).toBe(false);
    });

    it('closes an open popover when its button is pressed again', async () => {
        const { container } = await start();
        const btnColumns = el(container, '#btn-qmon-columns');

        btnColumns.click();
        btnColumns.click();

        expect(isOpen(el(container, '#qmon-pop-columns'))).toBe(false);
        expect(btnColumns.getAttribute('aria-expanded')).toBe('false');
    });

    it('closes an open popover when the view is left', async () => {
        const { container, eventBus } = await start();
        el(container, '#btn-qmon-vpns').click();

        activate(eventBus, 'queue-subscription-explorer');

        expect(isOpen(el(container, '#qmon-pop-vpns'))).toBe(false);
    });
});

describe('QueueMonitorModule queue popup', () => {
    const link = (c: HTMLElement, vpn: string, queue: string): HTMLButtonElement => {
        const found = [...c.querySelectorAll<HTMLButtonElement>('#qmon-body .qmon-link')]
            .find(b => b.dataset.vpn === vpn && b.dataset.queue === queue);
        return found as HTMLButtonElement;
    };
    const dialog = (c: HTMLElement): HTMLDialogElement => el<HTMLDialogElement>(c, '#qmon-detail');

    async function openPopup(): Promise<Setup> {
        const s = await start();
        link(s.container, 'vpn-1', 'orders.new').click();
        await flush();
        return s;
    }

    it('opens the popup of the queue whose name is pressed', async () => {
        const { container } = await openPopup();

        expect(dialog(container).open).toBe(true);
        expect(el(container, '#qmon-detail-title').textContent).toBe('orders.new');
        expect(el(container, '#qmon-detail-vpn').textContent).toBe('Message VPN vpn-1');
        expect(svc.readQueue).toHaveBeenCalledWith('vpn-1', 'orders.new', expect.any(AbortSignal));
        expect(el(container, '#qmon-detail-body').textContent).toContain('Consumers (2)');
    });

    it('does not open a popup when the click lands on another cell of the row', async () => {
        const { container } = await start();

        rowCells(container, 'vpn-1', 'orders.new')[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));

        expect(dialog(container).open).toBe(false);
        expect(svc.readQueue).not.toHaveBeenCalled();
    });

    it('stops polling the table while the popup is open and says so', async () => {
        const { container } = await openPopup();

        await advance(10 * POLL_INTERVAL_MS);

        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(status(container)).toBe('Stopped while a queue is open');
    });

    it('aborts a table poll in flight when the popup opens', async () => {
        const { container } = await start();
        slowOnce(10_000);
        await advance(POLL_INTERVAL_MS);
        const signal = svc.pollTarget.mock.calls[1][2] as AbortSignal;
        expect(signal.aborted).toBe(false);

        link(container, 'vpn-1', 'orders.new').click();

        expect(signal.aborted).toBe(true);
    });

    it('keeps Auto-refresh on while the popup is open, and polls the table at once when it closes, then every 30 s', async () => {
        const { container } = await openPopup();
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(autoShown(container)).toEqual([true, 'On']);

        el<HTMLButtonElement>(container, '#btn-qmon-detail-close').click();
        await flush();

        expect(dialog(container).open).toBe(false);
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
        expect(status(container)).toBe('Updated 10:00:00. Next poll in 30 s.');
        await advance(POLL_INTERVAL_MS);
        expect(svc.pollTarget).toHaveBeenCalledTimes(3);
    });

    it('reads nothing for the table when the popup closes while Auto-refresh is off', async () => {
        const { container } = await start();
        setAuto(container, false);
        link(container, 'vpn-1', 'orders.new').click();
        await flush();

        el<HTMLButtonElement>(container, '#btn-qmon-detail-close').click();
        await advance(10 * POLL_INTERVAL_MS);

        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(status(container)).toBe('Updated 10:00:00.');
    });

    it('stops the popup\'s polling when it closes', async () => {
        const { container } = await openPopup();
        const reads = svc.readQueue.mock.calls.length;

        el<HTMLButtonElement>(container, '#btn-qmon-detail-close').click();
        await advance(10 * POLL_INTERVAL_MS);

        expect(svc.readQueue).toHaveBeenCalledTimes(reads);
    });

    it('closes the popup and polls nothing when the view is left', async () => {
        const { container, eventBus } = await openPopup();

        activate(eventBus, 'queue-subscription-explorer');
        await advance(10 * POLL_INTERVAL_MS);

        expect(dialog(container).open).toBe(false);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(svc.readQueue).toHaveBeenCalledTimes(1);
        expect(autoShown(container)).toEqual([false, 'Off']);
        expect(status(container)).toBe('Updated 10:00:00.');
    });

    it('closes the popup and polls nothing when SEMP disconnects', async () => {
        const { container, eventBus } = await openPopup();

        connect(eventBus, false);
        await advance(10 * POLL_INTERVAL_MS);

        expect(dialog(container).open).toBe(false);
        expect(svc.pollTarget).toHaveBeenCalledTimes(1);
        expect(svc.readQueue).toHaveBeenCalledTimes(1);
        expect(names(container)).toEqual([]);
    });

    it('closes the popup when permissions change, and the table loads the VPNs again at once', async () => {
        const { container, eventBus } = await openPopup();

        eventBus.emit('rbac:changed');
        await flush();

        expect(dialog(container).open).toBe(false);
        expect(svc.listVpns).toHaveBeenCalledTimes(2);
        expect(svc.pollTarget).toHaveBeenCalledTimes(2);
        await advance(10 * POLL_INTERVAL_MS);
        expect(svc.readQueue).toHaveBeenCalledTimes(1);
    });
});
