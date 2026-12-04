/**
 * The popup of one queue. It owns the `<dialog>` of the module's template: it
 * polls that one queue through its own poller (the same pacing and idle rules
 * as the table's), draws the figures, consumers, topic subscriptions and
 * settings, and tells the module when it has closed so the table can carry on.
 *
 * A result that arrives after the popup closed is dropped by its signal: closing
 * stops the poller, which aborts the poll in flight, and every `await` in a poll
 * checks the signal before it touches the page.
 */
import { attachBackdropClose, openModal, required } from '../../core/dom';
import { PAGE_DELAY_MS } from '../../core/services/semp-discovery';
import { errMessage, escapeHtml } from '../../core/utils';
import { logger } from '../../core/logger';
import type { QueueDetail } from './parse';
import { createPoller, type PollerState } from './poller';
import type { createService } from './service';
import { detailHtml, diffDetail, formatClock, loadingHtml, missingHtml, type DetailDeltas, type TopicsView } from './detail-view';

const log = logger.withTag('QueueMonitor');

export interface QueueDetailOptions {
    service: Pick<ReturnType<typeof createService>, 'readQueue' | 'readTopics'>;
    /** Time from the end of one poll to the start of the next. */
    intervalMs: number;
    /** With no input for this long, the next due poll pauses instead. */
    idleMs: number;
    /** Called once each time the popup has closed, however it closed. */
    onClose: () => void;
}

export interface QueueDetailPopup {
    /** Show the popup for one queue and poll it at once. */
    open(vpn: string, queue: string): void;
    /** Close the popup and stop its poll; nothing happens when it is closed. */
    close(): void;
    isOpen(): boolean;
}

export function createQueueDetail(container: HTMLElement, options: QueueDetailOptions): QueueDetailPopup {
    const { service, onClose } = options;

    const dialog = required<HTMLDialogElement>(container, '#qmon-detail');
    const elTitle = required<HTMLElement>(dialog, '#qmon-detail-title');
    const elVpn = required<HTMLElement>(dialog, '#qmon-detail-vpn');
    const btnClose = required<HTMLButtonElement>(dialog, '#btn-qmon-detail-close');
    const btnRefresh = required<HTMLButtonElement>(dialog, '#btn-qmon-detail-refresh');
    const elStatus = required<HTMLElement>(dialog, '#qmon-detail-status');
    const elBody = required<HTMLElement>(dialog, '#qmon-detail-body');

    let opened = false;
    let target = { vpn: '', queue: '' };
    let detail: QueueDetail | null = null;
    let deltas: DetailDeltas = {};
    let topics: TopicsView = { topics: null, error: null };
    // The topic count the list was read at; undefined when no read has succeeded since the last failure.
    let topicsFor: number | null | undefined;
    let forceTopics = false;
    let pollerState: PollerState = { phase: 'stopped' };
    let updatedText = '';
    let lastError: string | null = null;
    let ticker: ReturnType<typeof setInterval> | undefined;

    const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

    /* ---------------- status ---------------- */

    function renderStatus(): void {
        const state = pollerState;
        // A stopped popup has nothing to read: the queue is gone, or the popup is closed.
        btnRefresh.disabled = state.phase === 'polling' || state.phase === 'stopped';
        if (state.phase === 'polling') {
            elStatus.innerHTML = '<span class="spinner-sm" aria-hidden="true"></span><span>Polling...</span>';
        } else if (state.phase === 'waiting') {
            const seconds = Math.max(0, Math.ceil((state.nextAt - Date.now()) / 1000));
            const next = `<span>${updatedText}Next poll in ${seconds} s.</span>`;
            elStatus.innerHTML = lastError === null
                ? next
                : `<span class="qmon-error">${escapeHtml(`Could not read the queue: ${lastError}`)}</span>${next}`;
        } else if (state.phase === 'paused') {
            elStatus.innerHTML = '<span class="badge badge-outline-warning">Paused</span>'
                + '<span>No activity for 5 minutes. Use the page or press Refresh data to carry on.</span>';
        } else {
            elStatus.textContent = '';
        }
    }

    // The countdown ticks once a second, only while the poller waits.
    function onPollerState(state: PollerState): void {
        pollerState = state;
        clearInterval(ticker);
        ticker = undefined;
        if (state.phase === 'waiting') ticker = setInterval(renderStatus, 1000);
        renderStatus();
    }

    /* ---------------- body ---------------- */

    function renderBody(current: QueueDetail): void {
        elBody.innerHTML = detailHtml(current, deltas, topics);
        // The meter's width is decided here, not in the markup: a style attribute is refused by the page's policy.
        elBody.querySelectorAll<HTMLElement>('[data-meter]').forEach(meter => {
            meter.style.width = `${meter.dataset.meter}%`;
        });
    }

    /* ---------------- polling ---------------- */

    async function readTopics(current: QueueDetail, signal: AbortSignal): Promise<void> {
        await delay(PAGE_DELAY_MS);
        if (signal.aborted) return;
        const { vpn, queue } = target;
        const read = await service.readTopics(vpn, queue, signal);
        if (signal.aborted) return;
        if (read.ok) {
            topics = { topics: read.topics, readAt: new Date(), error: null };
            topicsFor = current.topicCount;
        } else {
            // The list on screen stays; the next poll tries again.
            topics = { ...topics, error: read.error };
            topicsFor = undefined;
        }
        renderBody(current);
    }

    async function run(signal: AbortSignal): Promise<void> {
        const { vpn, queue } = target;
        const result = await service.readQueue(vpn, queue, signal);
        if (signal.aborted) return;
        if (result.kind === 'missing') {
            detail = null;
            elBody.innerHTML = missingHtml();
            poller.stop();
            return;
        }
        if (result.kind === 'error') {
            lastError = result.error;
            return;
        }
        lastError = null;
        deltas = diffDetail(detail, result.detail);
        detail = result.detail;
        updatedText = `Updated ${formatClock(new Date())}. `;
        // The list is read when none has been, when the broker's count of subscriptions moved, and on request.
        const readAgain = forceTopics || topicsFor === undefined || result.detail.topicCount !== topicsFor;
        forceTopics = false;
        renderBody(result.detail);
        if (readAgain) await readTopics(result.detail, signal);
    }

    // A poll that throws is a fault in the popup, not a broker answer: it is logged and shown on the status line,
    // which the poller's move to `waiting` then draws.
    function onPollError(error: unknown): void {
        log.error(`Queue poll of ${target.vpn}/${target.queue} threw`, error);
        lastError = errMessage(error);
    }

    const poller = createPoller({
        run, intervalMs: options.intervalMs, idleMs: options.idleMs, onState: onPollerState, onError: onPollError,
    });

    btnRefresh.addEventListener('click', () => {
        forceTopics = true;
        poller.refresh();
    });

    for (const type of ['keydown', 'pointerdown', 'wheel']) {
        dialog.addEventListener(type, () => poller.noteInput(), { passive: true });
    }

    /* ---------------- open and close ---------------- */

    // The dialog's close event is queued by the browser, so `close()` runs this
    // at once and the event finds nothing left to do.
    function finish(): void {
        if (!opened) return;
        opened = false;
        poller.stop();
        onClose();
    }

    attachBackdropClose(dialog);
    btnClose.addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', finish);

    return {
        open(vpn, queue) {
            target = { vpn, queue };
            opened = true;
            detail = null;
            deltas = {};
            topics = { topics: null, error: null };
            topicsFor = undefined;
            forceTopics = false;
            updatedText = '';
            lastError = null;
            elTitle.textContent = queue;
            elVpn.textContent = `Message VPN ${vpn}`;
            elBody.innerHTML = loadingHtml();
            // Started first so Refresh data is already disabled when the popup opens and the focus lands on the body.
            poller.start();
            openModal(dialog);
        },
        close() {
            dialog.close();
            finish();
        },
        isOpen: () => opened,
    };
}
