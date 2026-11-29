/**
 * Pure scheduler for the Queue Monitor's polling. It runs one poll at a time,
 * waits `intervalMs` from the END of each poll, and pauses itself when the
 * user has not touched the page for `idleMs`. No DOM; the module feeds it
 * input and shows its state.
 */

export type PollerState =
    | { phase: 'stopped' }
    | { phase: 'polling' }
    /** `nextAt` is the epoch ms of the next automatic poll. */
    | { phase: 'waiting'; nextAt: number }
    | { phase: 'paused' };

export interface PollerOptions {
    /** One poll. Resolves when it has finished, whether it succeeded or not. */
    run: (signal: AbortSignal) => Promise<void>;
    /** Time from the end of one poll to the start of the next. */
    intervalMs: number;
    /** With no input for this long, the next due poll pauses instead. */
    idleMs: number;
    onState: (state: PollerState) => void;
    now?: () => number;
}

export interface Poller {
    /** From stopped: counts as input and polls at once. Otherwise does nothing. */
    start(): void;
    /** Abort the poll in flight, cancel the timer, go to stopped. */
    stop(): void;
    /** Input; polls at once from waiting or paused. A poll already in flight is left alone. */
    refresh(): void;
    /** Abort the poll in flight (if any) and poll again at once. Nothing while stopped. */
    restart(): void;
    /** Record input; polls at once from paused. */
    noteInput(): void;
    state(): PollerState;
}

export function createPoller(options: PollerOptions): Poller {
    const { run, intervalMs, idleMs, onState } = options;
    const now = options.now ?? (() => Date.now());
    let current: PollerState = { phase: 'stopped' };
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    let gen = 0;
    let lastInput = 0;

    function setState(next: PollerState): void {
        current = next;
        onState(next);
    }

    function cancelTimer(): void {
        if (timer !== null) clearTimeout(timer);
        timer = null;
    }

    function abortInFlight(): void {
        controller?.abort();
        controller = null;
    }

    function poll(): void {
        cancelTimer();
        abortInFlight();
        const myGen = ++gen;
        const mine = new AbortController();
        controller = mine;
        setState({ phase: 'polling' });
        const settled = (): void => {
            if (myGen !== gen) return;
            controller = null;
            setState({ phase: 'waiting', nextAt: now() + intervalMs });
            timer = setTimeout(onTimer, intervalMs);
        };
        run(mine.signal).then(settled, settled);
    }

    function onTimer(): void {
        timer = null;
        if (now() - lastInput >= idleMs) setState({ phase: 'paused' });
        else poll();
    }

    return {
        start() {
            if (current.phase !== 'stopped') return;
            lastInput = now();
            poll();
        },
        stop() {
            gen++;
            cancelTimer();
            abortInFlight();
            if (current.phase !== 'stopped') setState({ phase: 'stopped' });
        },
        refresh() {
            lastInput = now();
            if (current.phase === 'waiting' || current.phase === 'paused') poll();
        },
        restart() {
            if (current.phase !== 'stopped') poll();
        },
        noteInput() {
            lastInput = now();
            if (current.phase === 'paused') poll();
        },
        state: () => current,
    };
}
