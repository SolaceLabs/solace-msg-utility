/**
 * Queue Monitor Module
 *
 * Polls the queues of the chosen VPNs over SEMP v1 and shows spool and
 * consumer figures in one table, with the numbers that moved since the last
 * poll marked. Nothing is read until the user asks: Refresh data lists the VPNs
 * again and reads once, and the Auto-refresh switch turns polling on until it
 * is turned off, the page is left or SEMP disconnects. The poller
 * (`poller.ts`) paces the polls and pauses itself when the page is left
 * alone; this module owns the DOM,
 * the VPN and name choice sent to the broker, and the column and filter choice
 * applied to the rows already fetched. A queue's name opens its popup
 * (`detail.ts`); the table is not polled while the popup is open, and with
 * Auto-refresh on it polls at once when the popup closes.
 */

import { ALL_VPNS, createService, pollTargets } from './service';
import { createPoller, type PollerState } from './poller';
import { createTablePrefs } from './prefs';
import { createQueueDetail } from './detail';
import { rowKey, type QueueRow } from './parse';
import {
    COLUMNS, CHOOSABLE_COLUMNS, DEFAULT_COLUMNS, DEFAULT_SORT, GROUPS,
    bodyHtml, colsHtml, columnsWidthRem, diffRows, filterRows, headHtml, nextSort, numberFilter, sortRows, visibleColumns,
    type ColumnId, type ColumnKind, type RowDeltas, type SortState,
} from './table';
import { required, setError } from '../../core/dom';
import { createGate } from '../../core/components/module-gate';
import { PAGE_DELAY_MS } from '../../core/services/semp-discovery';
import { INPUT_DEBOUNCE_MS } from '../../core/timing';
import { showToast } from '../../core/toast';
import { errMessage, escapeHtml, queueFilterProblem } from '../../core/utils';
import { logger } from '../../core/logger';
import type { AppContext } from '../../core/types';

const log = logger.withTag('QueueMonitor');

const MODULE_ID = 'queue-monitor';

/** Time from the end of one poll to the start of the next. */
export const POLL_INTERVAL_MS = 30_000;

/** With no input for this long, the next due poll pauses instead. */
export const IDLE_PAUSE_MS = 5 * 60_000;

const KIND_OF = new Map<string, ColumnKind>(COLUMNS.map(c => [c.id, c.kind]));

function formatCount(value: number): string {
    return value.toLocaleString('en-GB');
}

/** The Columns popover: one tick box per optional column under its group, then the reset button. */
function columnsPopHtml(): string {
    const groups = GROUPS.map(group => {
        const boxes = CHOOSABLE_COLUMNS.filter(c => c.group === group).map(c =>
            `<label class="qmon-check"><input type="checkbox" value="${c.id}"> ${escapeHtml(c.label)}</label>`,
        ).join('');
        return `<div class="qmon-pop-group"><p class="qmon-pop-title">${group}</p>${boxes}</div>`;
    }).join('');
    return `<div class="qmon-pop-groups">${groups}</div><hr><button id="btn-qmon-columns-reset" type="button" class="btn btn-secondary btn-compact">Back to the usual columns</button>`;
}

export const QueueMonitorModule = {
    name: 'Queue Monitor',
    id: MODULE_ID,

    icon: '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 12 18 12 15 21 9 3 6 12 2 12"></polyline></svg>',

    async install(app: AppContext) {
        const { container, appState, eventBus } = app;
        const service = createService(app);

        // The SEMP-connection gate is created by the shared component (markup
        // owned there); the monitor card stays template-owned.
        const gate = createGate(container, {
            id: 'qmon-gate',
            title: 'SEMP Connection Required',
            message: 'Please establish a SEMP connection to monitor queues.',
        });

        // Required elements -- fail loudly at install time if any are missing.
        const elCard = required<HTMLElement>(container, '#qmon-card');
        const inAuto = required<HTMLInputElement>(container, '#qmon-auto');
        const elAutoState = required<HTMLElement>(container, '#qmon-auto-state');
        const btnRefresh = required<HTMLButtonElement>(container, '#btn-qmon-refresh');
        const elStatus = required<HTMLElement>(container, '#qmon-status');
        const elCount = required<HTMLElement>(container, '#qmon-count');
        const inFit = required<HTMLInputElement>(container, '#qmon-fit');
        const btnColumns = required<HTMLButtonElement>(container, '#btn-qmon-columns');
        const popColumns = required<HTMLElement>(container, '#qmon-pop-columns');
        const btnVpns = required<HTMLButtonElement>(container, '#btn-qmon-vpns');
        const popVpns = required<HTMLElement>(container, '#qmon-pop-vpns');
        const inName = required<HTMLInputElement>(container, '#qmon-name');
        const elNameProblem = required<HTMLElement>(container, '#qmon-name-problem');
        const elWarning = required<HTMLElement>(container, '#qmon-warning');
        const table = required<HTMLTableElement>(container, '#qmon-table');
        const elCols = required<HTMLElement>(container, '#qmon-cols');
        const thead = required<HTMLElement>(container, '#qmon-head');
        const tbody = required<HTMLElement>(container, '#qmon-body');

        popColumns.innerHTML = columnsPopHtml();
        const btnColumnsReset = required<HTMLButtonElement>(popColumns, '#btn-qmon-columns-reset');

        const prefs = createTablePrefs({ known: CHOOSABLE_COLUMNS.map(c => c.id), defaults: DEFAULT_COLUMNS });

        // What the module shows and what it sends to the broker. Everything
        // the broker answered is forgotten on disconnect.
        let connected = appState.isSempConnected;
        let onScreen = false;
        // Auto-refresh is on. It stays on while a queue's popup is open, and goes off with the page or the connection.
        let auto = false;
        let pollerState: PollerState = { phase: 'stopped' };
        let progress = '';
        let ticker: ReturnType<typeof setInterval> | undefined;
        let restartTimer: ReturnType<typeof setTimeout> | undefined;

        let chosen = prefs.load();
        // Fit to window: the columns are squeezed into the frame instead of scrolling sideways.
        let fit = prefs.loadFit();
        let sort: SortState = DEFAULT_SORT;
        const filters: Record<string, string> = {};
        let nameFilter = '';

        let listLoaded = false;
        let listed: string[] = [];
        let selected = new Set<string>();

        let rows: QueueRow[] = [];
        let deltas: RowDeltas = new Map();
        let previous = new Map<string, QueueRow>();
        let updatedAt: Date | null = null;
        let failures: string[] = [];
        let hadFailures = false;
        // Refresh data lists the VPNs again before it reads; cleared once a list has succeeded.
        let relistPending = false;

        /* ---------------- status ---------------- */

        function renderStatus(): void {
            const state = pollerState;
            btnRefresh.disabled = state.phase === 'polling';
            if (state.phase === 'polling') {
                elStatus.innerHTML = `<span class="spinner-sm" aria-hidden="true"></span><span>${escapeHtml(progress)}</span>`;
            } else if (state.phase === 'waiting') {
                const seconds = Math.max(0, Math.ceil((state.nextAt - Date.now()) / 1000));
                const updated = updatedAt ? `Updated ${updatedAt.toLocaleTimeString('en-GB', { hour12: false })}. ` : '';
                elStatus.textContent = `${updated}Next poll in ${seconds} s.`;
            } else if (state.phase === 'paused') {
                elStatus.innerHTML = '<span class="badge badge-outline-warning">Paused</span>'
                    + '<span>No activity for 5 minutes. Use the page or press Refresh data to carry on.</span>';
            } else if (detail.isOpen()) {
                elStatus.textContent = 'Stopped while a queue is open';
            } else {
                elStatus.textContent = updatedAt ? `Updated ${updatedAt.toLocaleTimeString('en-GB', { hour12: false })}.` : '';
            }
        }

        function renderAuto(): void {
            inAuto.checked = auto;
            elAutoState.textContent = auto ? 'On' : 'Off';
        }

        // The countdown ticks once a second, only while the poller waits.
        function onPollerState(state: PollerState): void {
            pollerState = state;
            clearInterval(ticker);
            ticker = undefined;
            if (state.phase === 'polling') progress = 'Polling...';
            if (state.phase === 'waiting') ticker = setInterval(renderStatus, 1000);
            renderStatus();
        }

        /* ---------------- table ---------------- */

        function markSort(): void {
            thead.querySelectorAll<HTMLElement>('th[data-col]').forEach(th => {
                if (th.dataset.col === sort.col) th.setAttribute('aria-sort', sort.dir === 'asc' ? 'ascending' : 'descending');
                else th.removeAttribute('aria-sort');
            });
        }

        // The table's least width follows the columns shown, so a narrower frame scrolls sideways. With Fit to
        // window on there is none: the stylesheet shares out what VPN and Queue leave of the frame.
        function applyWidths(): void {
            const full = columnsWidthRem(visibleColumns(chosen));
            table.classList.toggle('qmon-table-fit', fit);
            table.style.minWidth = fit ? '' : `${full}rem`;
            table.style.setProperty('--qmon-full-rem', String(full));
        }

        // Rendered when the columns change, not on every poll, so a filter box keeps its focus.
        function renderHead(): void {
            const columns = visibleColumns(chosen);
            elCols.innerHTML = colsHtml(columns);
            applyWidths();
            thead.innerHTML = headHtml(columns, filters);
            markSort();
        }

        function renderBody(): void {
            const shown = filterRows(rows, filters);
            let emptyText = 'No queue passes the filters.';
            if (updatedAt === null) emptyText = 'No queues have been read yet.';
            else if (listLoaded && selected.size === 0) emptyText = 'No VPN is selected.';
            else if (rows.length === 0) emptyText = 'The broker returned no queue for this VPN choice and name.';
            tbody.innerHTML = bodyHtml(sortRows(shown, sort), visibleColumns(chosen), deltas, emptyText);
            elCount.textContent = shown.length === rows.length
                ? `${formatCount(rows.length)} queues`
                : `Showing ${formatCount(shown.length)} of ${formatCount(rows.length)} queues`;
        }

        function renderWarning(): void {
            setError(elWarning, failures.length ? failures.join(' ') : null);
        }

        thead.addEventListener('click', (e) => {
            const btn = (e.target as Element).closest<HTMLElement>('[data-sort]');
            if (!btn) return;
            sort = nextSort(sort, btn.dataset.sort as ColumnId);
            markSort();
            renderBody();
        });

        function onFilterControl(e: Event): void {
            const control = e.target as HTMLInputElement | HTMLSelectElement;
            const id = control.dataset.filter as string;
            filters[id] = control.value;
            if (control.matches('input')) {
                control.classList.toggle('is-invalid', !numberFilter(control.value, KIND_OF.get(id) as ColumnKind).ok);
            }
            renderBody();
        }
        thead.addEventListener('input', onFilterControl);
        thead.addEventListener('change', onFilterControl);

        // The queue's popup takes over the polling: the table stops until it closes.
        tbody.addEventListener('click', (e) => {
            const link = (e.target as Element).closest<HTMLElement>('.qmon-link');
            if (!link) return;
            detail.open(link.dataset.vpn as string, link.dataset.queue as string);
            poller.stop();
        });

        /* ---------------- popovers ---------------- */

        const popovers = [{ btn: btnColumns, pop: popColumns }, { btn: btnVpns, pop: popVpns }];

        function closePops(): void {
            for (const { btn, pop } of popovers) {
                pop.classList.add('hidden');
                btn.setAttribute('aria-expanded', 'false');
            }
        }

        // A button opens its own popover and closes the other.
        function togglePop(btn: HTMLElement, pop: HTMLElement): void {
            const opening = pop.classList.contains('hidden');
            closePops();
            if (!opening) return;
            pop.classList.remove('hidden');
            btn.setAttribute('aria-expanded', 'true');
        }
        for (const { btn, pop } of popovers) btn.addEventListener('click', () => togglePop(btn, pop));

        container.addEventListener('pointerdown', (e) => {
            if (!(e.target as Element).closest('.qmon-pop-anchor')) closePops();
        });
        container.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closePops();
        });

        /* ---------------- columns ---------------- */

        function syncColumnBoxes(): void {
            popColumns.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(box => {
                box.checked = chosen.has(box.value);
            });
        }

        // A hidden column's filter goes with it, so no filter works out of sight.
        function applyColumnChoice(): void {
            prefs.save(chosen);
            for (const col of CHOOSABLE_COLUMNS) {
                if (!chosen.has(col.id)) delete filters[col.id];
            }
            renderHead();
            renderBody();
        }

        popColumns.addEventListener('change', (e) => {
            const box = e.target as HTMLInputElement;
            if (box.checked) chosen.add(box.value);
            else chosen.delete(box.value);
            applyColumnChoice();
        });

        btnColumnsReset.addEventListener('click', () => {
            chosen = new Set(DEFAULT_COLUMNS);
            syncColumnBoxes();
            applyColumnChoice();
        });

        inFit.addEventListener('change', () => {
            fit = inFit.checked;
            prefs.saveFit(fit);
            applyWidths();
        });

        /* ---------------- VPN choice ---------------- */

        function vpnSummary(): string {
            if (!listLoaded) return 'All VPNs';
            const names = listed.filter(v => selected.has(v));
            if (names.length === listed.length) return `All VPNs (${listed.length})`;
            if (names.length === 0) return 'No VPN selected';
            if (names.length <= 2) return names.join(', ');
            return `${names.length} of ${listed.length} VPNs`;
        }

        function syncVpnBoxes(): void {
            btnVpns.textContent = vpnSummary();
            popVpns.querySelectorAll<HTMLInputElement>('input[type="checkbox"]').forEach(box => {
                box.checked = box.hasAttribute('data-vpn-all')
                    ? listed.every(v => selected.has(v))
                    : selected.has(box.value);
            });
        }

        function renderVpnControl(): void {
            if (listLoaded) {
                const all = '<label class="qmon-check"><input type="checkbox" data-vpn-all> All VPNs</label><hr>';
                const each = listed.map(v =>
                    `<label class="qmon-check"><input type="checkbox" value="${escapeHtml(v)}"> ${escapeHtml(v)}</label>`,
                ).join('');
                popVpns.innerHTML = all + each;
            } else {
                popVpns.innerHTML = '<p class="qmon-hint">The VPN list loads with the first poll.</p>';
            }
            syncVpnBoxes();
        }

        popVpns.addEventListener('change', (e) => {
            const box = e.target as HTMLInputElement;
            if (box.hasAttribute('data-vpn-all')) selected = new Set(box.checked ? listed : []);
            else if (box.checked) selected.add(box.value);
            else selected.delete(box.value);
            syncVpnBoxes();
            scheduleRestart();
        });

        // One timer for the VPN and name choices: the poll in flight is dropped
        // and a poll that fits the new choice starts.
        function scheduleRestart(): void {
            clearTimeout(restartTimer);
            restartTimer = setTimeout(() => poller.restart(), INPUT_DEBOUNCE_MS);
        }

        /* ---------------- queue name ---------------- */

        inName.addEventListener('input', () => {
            const problem = queueFilterProblem(inName.value);
            inName.classList.toggle('is-invalid', problem !== null);
            elNameProblem.textContent = problem ?? '';
            if (problem) return;
            nameFilter = inName.value.trim();
            scheduleRestart();
        });

        /* ---------------- polling ---------------- */

        const delay = (ms: number): Promise<void> => new Promise(resolve => setTimeout(resolve, ms));

        // The first failure of a poll is shown and logged once; a failure that carries on
        // poll after poll adds no toast and no log line. The poll that ends the outage logs once.
        function recordFailures(next: string[]): void {
            failures = next;
            renderWarning();
            if (next.length > 0 && !hadFailures) {
                showToast(next[0], 'error');
                log.warn(`Queue poll failed: ${next.join('; ')}`);
            } else if (next.length === 0 && hadFailures) {
                log.info('Queue polls have recovered.');
            }
            hadFailures = next.length > 0;
        }

        async function run(signal: AbortSignal): Promise<void> {
            if (!listLoaded || relistPending) {
                const result = await service.listVpns(signal);
                if (signal.aborted) return;
                if (!result.ok) {
                    recordFailures([`Could not list the VPNs: ${result.error}`]);
                    return;
                }
                // A choice of every VPN stays every VPN; otherwise the ticks of VPNs still listed
                // stay, a new VPN is left unticked and a VPN that is gone drops out.
                const wasAll = listed.every(v => selected.has(v));
                selected = new Set(wasAll ? result.vpns : result.vpns.filter(v => selected.has(v)));
                listed = result.vpns;
                listLoaded = true;
                relistPending = false;
                renderVpnControl();
            }

            const targets = pollTargets(listed, selected, appState.managed != null);
            const gathered: QueueRow[] = [];
            const failed: string[] = [];
            for (const [i, target] of targets.entries()) {
                if (i > 0) {
                    await delay(PAGE_DELAY_MS);
                    if (signal.aborted) return;
                }
                progress = target === ALL_VPNS ? 'Polling all VPNs...' : `Polling ${target} (${i + 1} of ${targets.length})...`;
                renderStatus();
                const result = await service.pollTarget(target, nameFilter, signal);
                if (signal.aborted) return;
                if (result.ok) gathered.push(...result.rows);
                else if (target === ALL_VPNS) failed.push(`Could not read the queues: ${result.error}`);
                else failed.push(`${target}: ${result.error}. Its queues are left out until a poll succeeds.`);
            }

            // Nothing was read: the last good table, its time and its rise and fall baseline stay.
            if (targets.length > 0 && failed.length === targets.length) {
                recordFailures(failed);
                return;
            }

            deltas = diffRows(previous, gathered);
            previous = new Map(gathered.map(r => [rowKey(r), r]));
            rows = gathered;
            updatedAt = new Date();
            renderBody();
            recordFailures(failed);
        }

        // A poll that throws is a fault in the module, not a broker answer: it is logged and shown in the warning.
        function onPollError(error: unknown): void {
            log.error('Queue poll threw', error);
            recordFailures([`The poll failed: ${errMessage(error)}`]);
        }

        const poller = createPoller({
            run, intervalMs: POLL_INTERVAL_MS, idleMs: IDLE_PAUSE_MS, onState: onPollerState, onError: onPollError,
        });

        // The next read lists the VPNs again. With Auto-refresh off this reads once and the poller is stopped again.
        // A click during a poll changes nothing in the poller; the flag stays until a list succeeds.
        btnRefresh.addEventListener('click', () => {
            relistPending = true;
            poller.refresh();
        });

        inAuto.addEventListener('change', () => {
            auto = inAuto.checked;
            renderAuto();
            if (auto) syncPolling();
            else poller.stop();
        });

        const detail = createQueueDetail(container, {
            service, intervalMs: POLL_INTERVAL_MS, idleMs: IDLE_PAUSE_MS,
            // The stopped line goes with the popup, whether or not the table polls again.
            onClose: () => { renderStatus(); syncPolling(); },
        });

        for (const type of ['keydown', 'pointerdown', 'wheel']) {
            container.addEventListener(type, () => poller.noteInput(), { passive: true });
        }

        /* ---------------- visibility and lifecycle ---------------- */

        // Gate (SEMP disconnected) vs the monitor card -- the module owns the
        // mutual exclusion; the component is view-unaware.
        function applyVisibility(): void {
            if (connected) {
                gate.hide();
                elCard.classList.remove('hidden');
            } else {
                gate.show();
                elCard.classList.add('hidden');
            }
        }

        // The poller runs only while this view is on screen, SEMP is connected and Auto-refresh is on.
        // Leaving the view or losing the connection turns Auto-refresh off, so every visit starts with it off.
        function syncPolling(): void {
            if (onScreen && connected) {
                if (auto) poller.start();
                return;
            }
            auto = false;
            renderAuto();
            poller.stop();
            closePops();
        }

        function forgetVpns(): void {
            listLoaded = false;
            relistPending = false;
            listed = [];
            selected = new Set();
            renderVpnControl();
        }

        function forgetBrokerData(): void {
            forgetVpns();
            rows = [];
            deltas = new Map();
            previous = new Map();
            updatedAt = null;
            failures = [];
            hadFailures = false;
            renderWarning();
            renderBody();
            renderStatus();
        }

        syncColumnBoxes();
        inFit.checked = fit;
        renderHead();
        renderBody();
        renderVpnControl();
        renderStatus();
        applyVisibility();

        eventBus.on('app:state-change', ({ key, value }) => {
            if (key !== 'isSempConnected') return;
            connected = value as boolean;
            applyVisibility();
            if (!connected) {
                detail.close();
                forgetBrokerData();
            }
            syncPolling();
        });

        eventBus.on('app:module-activated', ({ id }) => {
            onScreen = id === MODULE_ID;
            if (!onScreen) detail.close();
            syncPolling();
        });

        // A new entitlement can change which VPNs may be listed, and which queues may be seen:
        // an open popup closes, and a table that polls (at once, when the popup closes with
        // Auto-refresh on) loads the VPNs again. A stopped table reads nothing, so it forgets its rows.
        eventBus.on('rbac:changed', () => {
            forgetVpns();
            if (detail.isOpen()) detail.close();
            else poller.restart();
            if (pollerState.phase === 'stopped') forgetBrokerData();
        });

        log.info('Queue Monitor Module Setup Complete');
    }
};
