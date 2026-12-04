/**
 * Pure scheduler for the Queue Monitor's polling. It runs one poll at a time.
 * Once started, it waits `intervalMs` from the END of each poll and pauses
 * itself when the user has not touched the page for `idleMs`. While stopped
 * it reads only on `refresh()`, once, and is stopped again when that read
 * ends. No DOM; the module feeds it input and shows its state.
 */

export type PollerState =
    | { phase: 'stopped' }
    | { phase: 'polling' }
    /** `nextAt` is the epoch ms of the next automatic poll. */
    | { phase: 'waiting'; nextAt: number }
    | { phase: 'paused' };

export interface PollerOptions {
    /**
     * One poll. Resolves when it has finished, whether it succeeded or not.
     * A rejection is a fault in the poll itself: `onError` hears of it.
     */
    run: (signal: AbortSignal) => Promise<void>;
    /** Time from the end of one poll to the start of the next. */
    intervalMs: number;
    /** With no input for this long, the next due poll pauses instead. */
    idleMs: number;
    onState: (state: PollerState) => void;
    /**
     * Called once when a poll rejects, if that poll is still the current one
     * (a poll that was stopped or replaced is not reported). The poller then
     * carries on as after any poll that ends.
     */
    onError?: (error: unknown) => void;
    now?: () => number;
}

export interface Poller {
    /**
     * Turn the cycle on. From stopped: counts as input and polls at once.
     * During a one-off read, that read carries on into the cycle.
     */
    start(): void;
    /** Turn the cycle off: abort the poll in flight, cancel the timer, go to stopped. */
    stop(): void;
    /**
     * Input; polls at once unless a poll is in flight, which is left alone.
     * From stopped this is a one-off read, and the poller is stopped again when it ends.
     */
    refresh(): void;
    /** Abort the poll in flight (if any) and poll again at once. Nothing while stopped. */
    restart(): void;
    /** Record input; polls at once from paused. */
    noteInput(): void;
    state(): PollerState;
}

export function createPoller(options: PollerOptions): Poller {
    const { run, intervalMs, idleMs, onState, onError } = options;
    const now = options.now ?? (() => Date.now());
    let current: PollerState = { phase: 'stopped' };
    let timer: ReturnType<typeof setTimeout> | null = null;
    let controller: AbortController | null = null;
    let gen = 0;
    let lastInput = 0;
    // The cycle is on: between start() and stop(). Off, a poll that ends goes to stopped.
    let running = false;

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
            if (!running) {
                setState({ phase: 'stopped' });
                return;
            }
            setState({ phase: 'waiting', nextAt: now() + intervalMs });
            timer = setTimeout(onTimer, intervalMs);
        };
        const failed = (error: unknown): void => {
            try {
                if (myGen === gen) onError?.(error);
            } finally {
                settled();
            }
        };
        run(mine.signal).then(settled, failed);
    }

    function onTimer(): void {
        timer = null;
        if (now() - lastInput >= idleMs) setState({ phase: 'paused' });
        else poll();
    }

    return {
        start() {
            running = true;
            if (current.phase !== 'stopped') return;
            lastInput = now();
            poll();
        },
        stop() {
            running = false;
            gen++;
            cancelTimer();
            abortInFlight();
            if (current.phase !== 'stopped') setState({ phase: 'stopped' });
        },
        refresh() {
            lastInput = now();
            if (current.phase !== 'polling') poll();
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
