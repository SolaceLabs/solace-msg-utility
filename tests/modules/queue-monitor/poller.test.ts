import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createPoller, type PollerOptions, type PollerState } from '../../../src/modules/queue-monitor/poller';

const INTERVAL = 30_000;
const IDLE = 300_000;

interface PendingRun { signal: AbortSignal; resolve: () => void; reject: (e: unknown) => void }

/** A poller whose `run` finishes only when the test says so. */
function setup(overrides: Partial<PollerOptions> = {}) {
    const runs: PendingRun[] = [];
    const states: PollerState[] = [];
    const run = vi.fn((signal: AbortSignal) => new Promise<void>((resolve, reject) => {
        runs.push({ signal, resolve, reject });
    }));
    const poller = createPoller({
        run, intervalMs: INTERVAL, idleMs: IDLE, onState: s => states.push(s), ...overrides,
    });
    return { poller, run, runs, states };
}

/** Let the promise callbacks of a settled run run. */
const flush = () => vi.advanceTimersByTimeAsync(0);
const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms);

describe('queue-monitor/poller', () => {
    beforeEach(() => {
        vi.useFakeTimers();
        vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
    });
    afterEach(() => {
        vi.useRealTimers();
    });

    it('starts stopped and fetches nothing', async () => {
        const { poller, run, states } = setup();
        await advance(IDLE);
        expect(poller.state()).toEqual({ phase: 'stopped' });
        expect(run).not.toHaveBeenCalled();
        expect(states).toEqual([]);
    });

    describe('start', () => {
        it('polls at once with a fresh signal, and does nothing when called again', () => {
            const { poller, run, runs, states } = setup();
            poller.start();
            poller.start();
            expect(run).toHaveBeenCalledTimes(1);
            expect(runs[0].signal.aborted).toBe(false);
            expect(poller.state()).toEqual({ phase: 'polling' });
            expect(states).toEqual([{ phase: 'polling' }]);
        });

        it('does nothing while waiting or paused', async () => {
            const { poller, run, runs } = setup({ idleMs: INTERVAL });
            poller.start();
            runs[0].resolve();
            await flush();
            poller.start();
            expect(run).toHaveBeenCalledTimes(1);
            await advance(INTERVAL);
            expect(poller.state()).toEqual({ phase: 'paused' });
            poller.start();
            expect(run).toHaveBeenCalledTimes(1);
        });

        it('can start again after a stop', () => {
            const { poller, run } = setup();
            poller.start();
            poller.stop();
            poller.start();
            expect(run).toHaveBeenCalledTimes(2);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });
    });

    describe('polling and waiting', () => {
        it('waits one interval from the end of a poll', async () => {
            const { poller, run, runs, states } = setup();
            const base = Date.now();
            poller.start();
            runs[0].resolve();
            await flush();
            expect(poller.state()).toEqual({ phase: 'waiting', nextAt: base + INTERVAL });
            expect(states).toEqual([{ phase: 'polling' }, { phase: 'waiting', nextAt: base + INTERVAL }]);

            await advance(INTERVAL - 1);
            expect(run).toHaveBeenCalledTimes(1);
            await advance(1);
            expect(run).toHaveBeenCalledTimes(2);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });

        it('counts the interval from the end of a slow poll, not its start', async () => {
            const { poller, run, runs } = setup();
            const base = Date.now();
            poller.start();
            await advance(20_000);
            runs[0].resolve();
            await flush();
            expect(poller.state()).toEqual({ phase: 'waiting', nextAt: base + 20_000 + INTERVAL });

            await advance(INTERVAL - 1);
            expect(run).toHaveBeenCalledTimes(1);
            await advance(1);
            expect(run).toHaveBeenCalledTimes(2);
        });

        it('keeps one poll in flight however long it takes', async () => {
            const { poller, run } = setup();
            poller.start();
            await advance(IDLE);
            expect(run).toHaveBeenCalledTimes(1);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });

        it('schedules the next poll after a run that rejected', async () => {
            const { poller, run, runs } = setup();
            poller.start();
            runs[0].reject(new Error('broker unreachable'));
            await flush();
            expect(poller.state()).toMatchObject({ phase: 'waiting' });
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(2);
        });

        it('reports a rejected run to onError once, then settles as after any poll', async () => {
            const onError = vi.fn();
            const { poller, runs } = setup({ onError });
            const fault = new Error('render threw');
            poller.start();
            runs[0].reject(fault);
            await flush();
            expect(onError).toHaveBeenCalledTimes(1);
            expect(onError).toHaveBeenCalledWith(fault);
            expect(poller.state()).toMatchObject({ phase: 'waiting' });
        });

        it('goes to stopped after a rejected one-off read, having reported it', async () => {
            const onError = vi.fn();
            const { poller, runs } = setup({ onError });
            poller.refresh();
            runs[0].reject(new Error('parse threw'));
            await flush();
            expect(onError).toHaveBeenCalledTimes(1);
            expect(poller.state()).toEqual({ phase: 'stopped' });
        });

        it('does not report a rejection that arrives after stop() or after a restart replaced the poll', async () => {
            const onError = vi.fn();
            const { poller, runs } = setup({ onError });
            poller.start();
            poller.stop();
            runs[0].reject(new Error('late after stop'));
            await flush();

            poller.start();
            poller.restart();
            runs[1].reject(new Error('late after restart'));
            await flush();
            expect(onError).not.toHaveBeenCalled();
        });

        it('reads the time from the injected clock', async () => {
            const { poller, runs } = setup({ now: () => 5000 });
            poller.start();
            runs[0].resolve();
            await flush();
            expect(poller.state()).toEqual({ phase: 'waiting', nextAt: 5000 + INTERVAL });
        });
    });

    describe('idle pause', () => {
        it('pauses instead of polling when the user has been idle for idleMs', async () => {
            const { poller, run, runs, states } = setup({ idleMs: 2 * INTERVAL });
            poller.start();
            runs[0].resolve();
            await flush();
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(2);
            runs[1].resolve();
            await flush();
            await advance(INTERVAL);
            expect(poller.state()).toEqual({ phase: 'paused' });
            expect(run).toHaveBeenCalledTimes(2);
            expect(states.at(-1)).toEqual({ phase: 'paused' });
            await advance(IDLE);
            expect(run).toHaveBeenCalledTimes(2);
        });

        it('keeps polling when input arrived within idleMs', async () => {
            const { poller, run, runs } = setup({ idleMs: 2 * INTERVAL });
            poller.start();
            runs[0].resolve();
            await flush();
            await advance(INTERVAL);
            runs[1].resolve();
            await flush();
            await advance(INTERVAL - 1);
            poller.noteInput();
            await advance(1);
            expect(run).toHaveBeenCalledTimes(3);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });

        async function pause(): Promise<ReturnType<typeof setup>> {
            const s = setup({ idleMs: INTERVAL });
            s.poller.start();
            s.runs[0].resolve();
            await flush();
            await advance(INTERVAL);
            expect(s.poller.state()).toEqual({ phase: 'paused' });
            return s;
        }

        it('resumes with a poll at once on noteInput', async () => {
            const { poller, run } = await pause();
            poller.noteInput();
            expect(run).toHaveBeenCalledTimes(2);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });

        it('resumes with a poll at once on refresh', async () => {
            const { poller, run } = await pause();
            poller.refresh();
            expect(run).toHaveBeenCalledTimes(2);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });

        it('resumes with a poll at once on restart', async () => {
            const { poller, run } = await pause();
            poller.restart();
            expect(run).toHaveBeenCalledTimes(2);
        });
    });

    describe('refresh', () => {
        it('starts nothing while a poll is in flight', () => {
            const { poller, run } = setup();
            poller.start();
            poller.refresh();
            expect(run).toHaveBeenCalledTimes(1);
        });

        it('polls at once while waiting, and cancels the timer that was running', async () => {
            const { poller, run, runs } = setup();
            poller.start();
            runs[0].resolve();
            await flush();
            await advance(10_000);
            poller.refresh();
            expect(run).toHaveBeenCalledTimes(2);
            expect(poller.state()).toEqual({ phase: 'polling' });
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(2);
        });

        it('counts as input for the idle check', async () => {
            const { poller, run, runs } = setup({ idleMs: 2 * INTERVAL });
            poller.start();
            runs[0].resolve();
            await flush();
            await advance(INTERVAL);
            runs[1].resolve();
            await flush();
            await advance(INTERVAL - 1);
            poller.refresh();
            expect(run).toHaveBeenCalledTimes(3);
            runs[2].resolve();
            await flush();
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(4);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });
    });

    describe('one-off read (refresh while stopped)', () => {
        it('reads once, is stopped again when the read ends, and reads nothing more', async () => {
            const { poller, run, runs, states } = setup();
            poller.refresh();
            expect(run).toHaveBeenCalledTimes(1);
            expect(runs[0].signal.aborted).toBe(false);
            runs[0].resolve();
            await flush();
            expect(states).toEqual([{ phase: 'polling' }, { phase: 'stopped' }]);
            await advance(INTERVAL * 2);
            expect(run).toHaveBeenCalledTimes(1);
        });

        it('after a stop, reads once and does not turn the cycle back on', async () => {
            const { poller, run, runs } = setup();
            poller.start();
            runs[0].resolve();
            await flush();
            poller.stop();
            poller.refresh();
            runs[1].resolve();
            await flush();
            expect(poller.state()).toEqual({ phase: 'stopped' });
            await advance(INTERVAL * 2);
            expect(run).toHaveBeenCalledTimes(2);
        });

        it('carries on into the cycle when start comes while it is in flight, with no second request', async () => {
            const { poller, run, runs } = setup();
            const base = Date.now();
            poller.refresh();
            poller.start();
            expect(run).toHaveBeenCalledTimes(1);
            runs[0].resolve();
            await flush();
            expect(poller.state()).toEqual({ phase: 'waiting', nextAt: base + INTERVAL });
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(2);
        });

        it('is aborted by stop, and its settling later changes nothing', async () => {
            const { poller, runs, states } = setup();
            poller.refresh();
            poller.stop();
            expect(runs[0].signal.aborted).toBe(true);
            expect(states).toEqual([{ phase: 'polling' }, { phase: 'stopped' }]);
            runs[0].resolve();
            await flush();
            expect(states).toHaveLength(2);
        });

        it('is read again by restart, and the new read still ends stopped', async () => {
            const { poller, run, runs } = setup();
            poller.refresh();
            poller.restart();
            expect(runs[0].signal.aborted).toBe(true);
            expect(run).toHaveBeenCalledTimes(2);
            runs[1].resolve();
            await flush();
            expect(poller.state()).toEqual({ phase: 'stopped' });
        });
    });

    describe('noteInput', () => {
        it('starts nothing while stopped, polling or waiting', async () => {
            const { poller, run, runs } = setup();
            poller.noteInput();
            expect(run).not.toHaveBeenCalled();
            poller.start();
            poller.noteInput();
            expect(run).toHaveBeenCalledTimes(1);
            runs[0].resolve();
            await flush();
            poller.noteInput();
            expect(run).toHaveBeenCalledTimes(1);
            expect(poller.state()).toMatchObject({ phase: 'waiting' });
        });
    });

    describe('restart', () => {
        it('does nothing while stopped', () => {
            const { poller, run } = setup();
            poller.restart();
            expect(run).not.toHaveBeenCalled();
            expect(poller.state()).toEqual({ phase: 'stopped' });
        });

        it('aborts the poll in flight and polls again at once; the aborted poll settling changes nothing', async () => {
            const { poller, run, runs, states } = setup();
            poller.start();
            poller.restart();
            expect(runs[0].signal.aborted).toBe(true);
            expect(runs[1].signal.aborted).toBe(false);
            expect(run).toHaveBeenCalledTimes(2);

            const seen = states.length;
            runs[0].reject(new DOMException('aborted', 'AbortError'));
            await flush();
            expect(states).toHaveLength(seen);
            expect(poller.state()).toEqual({ phase: 'polling' });
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(2);

            runs[1].resolve();
            await flush();
            expect(poller.state()).toMatchObject({ phase: 'waiting' });
        });

        it('lets a superseded poll that resolves late change nothing', async () => {
            const { poller, runs, states } = setup();
            poller.start();
            poller.restart();
            const seen = states.length;
            runs[0].resolve();
            await flush();
            expect(states).toHaveLength(seen);
            expect(poller.state()).toEqual({ phase: 'polling' });
        });

        it('cancels the timer while waiting and polls at once', async () => {
            const { poller, run, runs } = setup();
            poller.start();
            runs[0].resolve();
            await flush();
            poller.restart();
            expect(run).toHaveBeenCalledTimes(2);
            expect(runs[0].signal.aborted).toBe(false);
            await advance(INTERVAL);
            expect(run).toHaveBeenCalledTimes(2);
        });
    });

    describe('stop', () => {
        it('aborts the poll in flight and goes to stopped; the poll settling later changes nothing', async () => {
            const { poller, run, runs, states } = setup();
            poller.start();
            poller.stop();
            expect(runs[0].signal.aborted).toBe(true);
            expect(poller.state()).toEqual({ phase: 'stopped' });
            expect(states).toEqual([{ phase: 'polling' }, { phase: 'stopped' }]);

            runs[0].resolve();
            await flush();
            await advance(INTERVAL * 2);
            expect(states).toHaveLength(2);
            expect(run).toHaveBeenCalledTimes(1);
        });

        it('cancels the timer while waiting', async () => {
            const { poller, run, runs } = setup();
            poller.start();
            runs[0].resolve();
            await flush();
            poller.stop();
            expect(poller.state()).toEqual({ phase: 'stopped' });
            await advance(INTERVAL * 2);
            expect(run).toHaveBeenCalledTimes(1);
        });

        it('stops a paused poller', async () => {
            const { poller, runs } = setup({ idleMs: INTERVAL });
            poller.start();
            runs[0].resolve();
            await flush();
            await advance(INTERVAL);
            poller.stop();
            expect(poller.state()).toEqual({ phase: 'stopped' });
        });

        it('reports nothing when it is already stopped', () => {
            const { poller, states } = setup();
            poller.stop();
            expect(states).toEqual([]);
        });
    });
});
