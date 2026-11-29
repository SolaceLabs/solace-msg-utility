import { required, attachBackdropClose, openModal } from '../../dom';
import { createFloatingList, type FloatingList } from '../../floating-list';
import { ICONS } from '../../icons';
import { INPUT_DEBOUNCE_MS } from '../../timing';
import { errMessage } from '../../utils';
import type { QueueSource } from '../../services/queue-source';

/**
 * Reusable queue picker -- a `<dialog>` that lets the user pick a `{VPN, queue}`
 * pair against a given `QueueSource`. Self-contained: owns its DOM, its CSS, and
 * its lifecycle. The kernel creates one per app (`createQueuePicker`) and
 * hands it to every module as `ctx.queuePicker`; callers invoke
 * `ctx.queuePicker.pick(source)` and await the chosen queue name (or `null`
 * on cancel).
 *
 * The picker is RBAC- and transport-agnostic: it consumes a `QueueSource`
 * (`listVpns` / `listQueues`) and never runs its own SEMP discovery, so it
 * behaves identically in every variant -- the connection that owns the source
 * decides where VPN/queue names come from (provisioned set vs live broker).
 *
 * Streams queues incrementally as source pages arrive (mirrors queue-discovery's
 * `for await` re-render-on-each-page pattern), so users get usable results
 * even on VPNs with thousands of queues. Filter is a CSS `display:none` toggle
 * applied on top of a static option list, also matching queue-discovery --
 * that lets the filter persist across page-arrival re-renders.
 *
 * The picker's cache, keyed by `source.key`, survives across `pick` calls
 * from every module that uses the picker. VPN
 * lists and per-VPN queue lists are cached on first fetch and reused on
 * subsequent opens; the user invalidates with the refresh icons, and a changed
 * `key` (e.g. an RBAC/provisioning edit) invalidates it automatically.
 *
 * The two dropdown lists are floating lists (`createFloatingList`): drawn above
 * the popup and placed against their field's row, so the popup's scrolling box
 * never cuts them. Opening the picker puts the cursor in the VPN field without
 * opening its list; a focus or a click on a field opens its list.
 *
 * Concurrency: one dialog open at a time per picker. A call while it is
 * open rejects with an error. The dialog DOM is lazily created on first use
 * and reused across calls (state resets per call).
 */

export interface PickQueueOptions {
    /** Pre-select this VPN once the VPN list loads. */
    defaultVpn?: string;
    /** Modal title. Defaults to "Pick a queue". */
    title?: string;
}

/** Picker resolution. Both fields are populated on Confirm; null on cancel. */
export interface PickQueueResult {
    vpn: string;
    queue: string;
}

interface Refs {
    dialog: HTMLDialogElement;
    title: HTMLElement;
    btnClose: HTMLButtonElement;
    vpnInput: HTMLInputElement;
    vpnList: HTMLDivElement;
    vpnFloat: FloatingList;
    btnVpnRefresh: HTMLButtonElement;
    queueInput: HTMLInputElement;
    queueList: HTMLDivElement;
    queueFloat: FloatingList;
    btnQueueRefresh: HTMLButtonElement;
    status: HTMLDivElement;
    btnCancel: HTMLButtonElement;
    btnConfirm: HTMLButtonElement;
}

interface State {
    source: QueueSource;
    selectedVpn: string | null;
    selectedQueue: string | null;
    vpns: string[] | null;
    queueCache: Map<string, string[]>;
    vpnFilterTimer: ReturnType<typeof setTimeout> | null;
    queueFilterTimer: ReturnType<typeof setTimeout> | null;
    vpnFetchGen: number;
    queueFetchGen: number;
    /** Aborts the running VPN / queue listing; replaced per fetch, fired on close. */
    vpnAbort: AbortController | null;
    queueAbort: AbortController | null;
}

/** The app's queue picker (`AppContext.queuePicker`). */
export interface QueuePicker {
    /**
     * Open the picker against `source`. Resolves with the chosen VPN and
     * queue, or `null` on cancel; rejects while this picker is already open.
     */
    pick(source: QueueSource, opts?: PickQueueOptions): Promise<PickQueueResult | null>;
}

interface PickerCache {
    key: string;
    vpns: string[] | null;
    queues: Map<string, string[]>;
}

/** A queue picker with its own dialog, cache and open state, all held in this closure. */
export function createQueuePicker(): QueuePicker {
    /**
     * The picker's cache, keyed by the source's `key`. Survives across `pick`
     * calls so reopening the picker is instant when the source is unchanged. The
     * user invalidates with the refresh icons; opening against a different source
     * `key` (different broker, or a managed RBAC/provisioning change) replaces the
     * cache automatically.
     */
    let cache: PickerCache | null = null;

    function ensureCache(source: QueueSource): PickerCache {
        if (cache?.key !== source.key) {
            cache = { key: source.key, vpns: null, queues: new Map() };
        }
        return cache;
    }

    let refs: Refs | null = null;
    let state: State | null = null;
    let pendingResolve: ((v: PickQueueResult | null) => void) | null = null;
    /** True while the popup is opening: the focus that opening gives the VPN field must not open its list. */
    let opening = false;

    function pick(source: QueueSource, opts: PickQueueOptions = {}): Promise<PickQueueResult | null> {
        if (pendingResolve) {
            return Promise.reject(new Error('Queue picker is already open'));
        }
        if (!refs) {
            refs = createDialogDOM();
            document.body.appendChild(refs.dialog);
            attachHandlers(refs);
        }

        return new Promise<PickQueueResult | null>((resolve) => {
            pendingResolve = resolve;
            const c = ensureCache(source);
            state = {
                source,
                selectedVpn: opts.defaultVpn ?? null,
                selectedQueue: null,
                vpns: c.vpns ? [...c.vpns] : null,
                queueCache: new Map(c.queues),
                vpnFilterTimer: null,
                queueFilterTimer: null,
                vpnFetchGen: 0,
                queueFetchGen: 0,
                vpnAbort: null,
                queueAbort: null,
            };

            const r = refs!;
            r.title.textContent = opts.title ?? 'Pick a queue';
            r.vpnInput.value = state.selectedVpn ?? '';
            r.vpnInput.disabled = false;
            r.btnVpnRefresh.disabled = false;
            r.queueInput.value = '';
            r.queueInput.disabled = true;
            r.btnQueueRefresh.disabled = true;
            r.btnConfirm.disabled = true;
            r.vpnList.innerHTML = '';
            r.queueList.innerHTML = '';
            r.vpnFloat.close();
            r.queueFloat.close();
            setStatus('');

            opening = true;
            try {
                openModal(r.dialog);
            } finally {
                opening = false;
            }

            if (state.vpns) {
                // Cache hit -- render the cached VPN list immediately so the user
                // sees options on first click. Skip the network round-trip.
                renderVpnList();
                applyVpnFilter();
                setStatus(`${state.vpns.length} VPN${state.vpns.length === 1 ? '' : 's'} loaded.`);
                if (state.selectedVpn && state.vpns.includes(state.selectedVpn)) {
                    selectVpn(state.selectedVpn);
                }
            } else {
                void fetchVpns();
            }
        });
    }

    function setStatus(msg: string): void {
        refs!.status.textContent = msg;
    }

    function resolveAndClose(value: PickQueueResult | null): void {
        const resolve = pendingResolve!;
        if (state!.vpnFilterTimer !== null) clearTimeout(state!.vpnFilterTimer);
        if (state!.queueFilterTimer !== null) clearTimeout(state!.queueFilterTimer);
        // Stop the paged requests of a listing still running for this picker.
        state!.vpnAbort?.abort();
        state!.queueAbort?.abort();
        pendingResolve = null;
        state = null;
        if (refs!.dialog.hasAttribute('open')) refs!.dialog.close();
        resolve(value);
    }

    async function fetchVpns(): Promise<void> {
        const source = state!.source;
        const gen = ++state!.vpnFetchGen;
        // A newer listing replaces this one: abort the old one's requests.
        state!.vpnAbort?.abort();
        const abort = new AbortController();
        state!.vpnAbort = abort;
        setStatus('Loading VPNs…');
        const accumulated: string[] = [];
        try {
            for await (const page of source.listVpns(abort.signal)) {
                // The generation guards a newer listing in this picker; the abort
                // also covers a later picker, whose generations restart at 0.
                if (!state || state.vpnFetchGen !== gen || abort.signal.aborted) return;
                if (!page.ok) {
                    setStatus(`Failed to load VPNs: ${page.error}`);
                    return;
                }
                accumulated.push(...page.data);
                accumulated.sort((a, b) => a.localeCompare(b));
                state.vpns = [...accumulated];
                renderVpnList();
                applyVpnFilter();
                setStatus(`Loading VPNs… (${accumulated.length} so far)`);
            }
            // A source may still await after its last page (QueueSource allows it),
            // and a Cancel, a Refresh, or a cancel-and-reopen (whose generations
            // restart at 0) can land in that window: a stale listing must not seed
            // the cache or overwrite the status.
            if (!state || state.vpnFetchGen !== gen || abort.signal.aborted) return;
            // Persist the just-fetched list to the picker cache so the next
            // pick() call against the same source gets instant render.
            ensureCache(source).vpns = [...accumulated];
            setStatus(`${accumulated.length} VPN${accumulated.length === 1 ? '' : 's'} loaded.`);

            if (state.selectedVpn && accumulated.includes(state.selectedVpn)) {
                selectVpn(state.selectedVpn);
            }
        /* v8 ignore start -- defensive catch around a contract that never throws:
         * the source generators catch every fetch / json / mapper error internally
         * and yield `{ok:false}` pages (the provisioned-VPN source yields a static
         * list), so errors never escape the for-await loop. */
        } catch (err: unknown) {
            if (state && state.vpnFetchGen === gen) {
                setStatus(`Failed to load VPNs: ${errMessage(err)}`);
            }
        }
        /* v8 ignore stop */
    }

    async function fetchQueues(): Promise<void> {
        const source = state!.source;
        const vpn = state!.selectedVpn!;
        const gen = ++state!.queueFetchGen;
        state!.queueAbort?.abort();
        const abort = new AbortController();
        state!.queueAbort = abort;
        setStatus(`Loading queues for ${vpn}…`);
        const accumulated: string[] = [];
        state!.queueCache.delete(vpn);
        try {
            for await (const page of source.listQueues(vpn, abort.signal)) {
                if (!state || state.queueFetchGen !== gen || abort.signal.aborted) return;
                if (!page.ok) {
                    setStatus(`Failed to load queues: ${page.error}`);
                    return;
                }
                accumulated.push(...page.data);
                accumulated.sort((a, b) => a.localeCompare(b));
                state.queueCache.set(vpn, [...accumulated]);
                renderQueueList();
                applyQueueFilter();
                setStatus(`Loading queues for ${vpn}… (${accumulated.length} so far)`);
            }
            // Same source-tail race as the fetchVpns post-loop guard.
            if (!state || state.queueFetchGen !== gen || abort.signal.aborted) return;
            // Persist this VPN's queue list to the picker cache.
            ensureCache(source).queues.set(vpn, [...accumulated]);
            setStatus(
                accumulated.length === 0
                    ? `No queues found in ${vpn}.`
                    : `${accumulated.length} queue${accumulated.length === 1 ? '' : 's'} loaded.`
            );
        /* v8 ignore start -- defensive catch around a contract that never throws:
         * the sources yield `{ok:false}` pages instead of throwing (see fetchVpns). */
        } catch (err: unknown) {
            if (state && state.queueFetchGen === gen) {
                setStatus(`Failed to load queues: ${errMessage(err)}`);
            }
        }
        /* v8 ignore stop */
    }

    function renderVpnList(): void {
        const r = refs!;
        const vpns = state!.vpns!;
        r.vpnList.innerHTML = '';
        if (vpns.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'picker-dropdown-option picker-dropdown-empty';
            empty.textContent = 'No VPNs available';
            r.vpnList.appendChild(empty);
            return;
        }
        for (const v of vpns) {
            const opt = document.createElement('div');
            opt.className = 'picker-dropdown-option';
            opt.textContent = v;
            opt.addEventListener('click', () => selectVpn(v));
            r.vpnList.appendChild(opt);
        }
    }

    function renderQueueList(): void {
        const r = refs!;
        const s = state!;
        // Both callers gate on cache-hit: fetchQueues writes the entry before
        // calling, and switchToVpn is guarded by `queueCache.has(vpn)`. The
        // non-null assertion documents that contract; if a future caller breaks
        // it, the resulting TypeError is louder than the `?? []` swallow it.
        const queues = s.queueCache.get(s.selectedVpn!)!;
        r.queueList.innerHTML = '';
        if (queues.length === 0) {
            const empty = document.createElement('div');
            empty.className = 'picker-dropdown-option picker-dropdown-empty';
            empty.textContent = 'No queues available';
            r.queueList.appendChild(empty);
            return;
        }
        for (const q of queues) {
            const opt = document.createElement('div');
            opt.className = 'picker-dropdown-option';
            opt.textContent = q;
            opt.addEventListener('click', () => selectQueue(q));
            r.queueList.appendChild(opt);
        }
    }

    function applyVpnFilter(): void {
        const r = refs!;
        const term = r.vpnInput.value.toLowerCase();
        const opts = r.vpnList.querySelectorAll<HTMLElement>('.picker-dropdown-option:not(.picker-dropdown-empty)');
        opts.forEach((opt) => {
            const text = opt.textContent.toLowerCase();
            opt.style.display = text.includes(term) ? '' : 'none';
        });
    }

    function applyQueueFilter(): void {
        const r = refs!;
        const term = r.queueInput.value.toLowerCase();
        const opts = r.queueList.querySelectorAll<HTMLElement>('.picker-dropdown-option:not(.picker-dropdown-empty)');
        opts.forEach((opt) => {
            const text = opt.textContent.toLowerCase();
            opt.style.display = text.includes(term) ? '' : 'none';
        });
    }

    function selectVpn(vpn: string): void {
        const s = state!;
        const r = refs!;
        s.selectedVpn = vpn;
        s.selectedQueue = null;
        r.vpnInput.value = vpn;
        r.vpnFloat.close();
        r.queueInput.value = '';
        r.queueInput.disabled = false;
        r.btnQueueRefresh.disabled = false;
        r.btnConfirm.disabled = true;
        r.queueList.innerHTML = '';

        if (s.queueCache.has(vpn)) {
            renderQueueList();
            applyQueueFilter();
            const queues = s.queueCache.get(vpn)!;
            setStatus(
                queues.length === 0
                    ? `No queues found in ${vpn}.`
                    : `${queues.length} queue${queues.length === 1 ? '' : 's'} loaded.`
            );
        } else {
            void fetchQueues();
        }
    }

    function selectQueue(queue: string): void {
        state!.selectedQueue = queue;
        refs!.queueInput.value = queue;
        refs!.queueFloat.close();
        refs!.btnConfirm.disabled = false;
    }

    function chevronSvg(): string {
        return `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <polyline points="6 9 12 15 18 9"></polyline>
        </svg>`;
    }

    function createDialogDOM(): Refs {
        const dialog = document.createElement('dialog') as HTMLDialogElement;
        dialog.className = 'picker-dialog modal-md';
        dialog.innerHTML = `
          <div class="modal-head">
            <div class="flex-row justify-between items-center mb-4">
              <h3 class="picker-title m-0">Pick a queue</h3>
              <button class="picker-close btn-icon modal-close" type="button" title="Close" aria-label="Close">${ICONS.close}</button>
            </div>
          </div>
          <div class="modal-body">
            <div class="picker-body">
              <div class="picker-field">
                <label>Message VPN</label>
                <div class="picker-vpn-row picker-searchable">
                  <div class="picker-input-wrap">
                    <input class="picker-vpn-input form-control" type="text" placeholder="Type or select a VPN…">
                    <span class="picker-select-icon">${chevronSvg()}</span>
                  </div>
                  <button class="picker-vpn-refresh btn btn-secondary" type="button" title="Refresh VPNs">↻</button>
                </div>
                <div class="picker-vpn-list picker-dropdown-list"></div>
              </div>
              <div class="picker-field">
                <label>Queue</label>
                <div class="picker-queue-row picker-searchable">
                  <div class="picker-input-wrap">
                    <input class="picker-queue-input form-control" type="text" placeholder="Select a VPN first" disabled>
                    <span class="picker-select-icon">${chevronSvg()}</span>
                  </div>
                  <button class="picker-queue-refresh btn btn-secondary" type="button" title="Refresh queues" disabled>↻</button>
                </div>
                <div class="picker-queue-list picker-dropdown-list"></div>
              </div>
              <div class="picker-status" aria-live="polite"></div>
            </div>
          </div>
          <div class="modal-foot">
            <div class="flex-row justify-end gap-2 mt-4">
              <button class="picker-cancel btn btn-secondary" type="button">Cancel</button>
              <button class="picker-confirm btn btn-primary" type="button" disabled>Confirm</button>
            </div>
          </div>
        `;
        const vpnList = required<HTMLDivElement>(dialog, '.picker-vpn-list');
        const queueList = required<HTMLDivElement>(dialog, '.picker-queue-list');
        return {
            dialog,
            title: required(dialog, '.picker-title'),
            btnClose: required(dialog, '.picker-close'),
            vpnInput: required(dialog, '.picker-vpn-input'),
            vpnList,
            vpnFloat: createFloatingList(required(dialog, '.picker-vpn-row'), vpnList),
            btnVpnRefresh: required(dialog, '.picker-vpn-refresh'),
            queueInput: required(dialog, '.picker-queue-input'),
            queueList,
            queueFloat: createFloatingList(required(dialog, '.picker-queue-row'), queueList),
            btnQueueRefresh: required(dialog, '.picker-queue-refresh'),
            status: required(dialog, '.picker-status'),
            btnCancel: required(dialog, '.picker-cancel'),
            btnConfirm: required(dialog, '.picker-confirm'),
        };
    }

    function attachHandlers(r: Refs): void {
        attachBackdropClose(r.dialog);

        r.dialog.addEventListener('close', () => {
            // No window listener of an open list outlives the popup.
            r.vpnFloat.close();
            r.queueFloat.close();
            if (pendingResolve) resolveAndClose(null);
        });
        r.btnClose.addEventListener('click', () => r.dialog.close());
        r.btnCancel.addEventListener('click', () => r.dialog.close());
        r.btnConfirm.addEventListener('click', () => {
            if (!state || !state.selectedQueue || !state.selectedVpn) return;
            resolveAndClose({ vpn: state.selectedVpn, queue: state.selectedQueue });
        });

        // VPN input: debounced filter on type, show full list on focus.
        r.vpnInput.addEventListener('input', () => {
            if (!state || !state.vpns) return;
            r.vpnFloat.open();
            if (state.vpnFilterTimer !== null) clearTimeout(state.vpnFilterTimer);
            state.vpnFilterTimer = setTimeout(() => {
                state!.vpnFilterTimer = null;
                applyVpnFilter();
            }, INPUT_DEBOUNCE_MS);
        });
        const openVpnList = (): void => {
            if (!state || !state.vpns) return;
            // The user clicking the field expects to see the full list of VPNs
            // (or at least everything that doesn't start matching their prior
            // selection). Match queue-discovery: when the input value is the
            // currently-selected VPN OR is empty, reset the filter to show
            // every option. Otherwise leave the existing filter as the user typed.
            if (r.vpnInput.value === '' || r.vpnInput.value === state.selectedVpn) {
                // Force the filter to consider an empty term so all options become
                // visible without rewriting the input value.
                const opts = r.vpnList.querySelectorAll<HTMLElement>(
                    '.picker-dropdown-option:not(.picker-dropdown-empty)',
                );
                opts.forEach((opt) => { opt.style.display = ''; });
            }
            // Placed last: the list is measured with the options it will show.
            r.vpnFloat.open();
        };
        r.vpnInput.addEventListener('focus', () => { if (!opening) openVpnList(); });
        r.vpnInput.addEventListener('click', openVpnList);
        r.btnVpnRefresh.addEventListener('click', () => {
            if (!state) return;
            // Drop the picker cache for this broker's VPN list; the next fetch
            // will repopulate it.
            ensureCache(state.source).vpns = null;
            state.vpns = null;
            r.vpnInput.value = '';
            r.vpnList.innerHTML = '';
            void fetchVpns();
        });

        r.queueInput.addEventListener('input', () => {
            if (!state || !state.selectedVpn || !state.queueCache.has(state.selectedVpn)) return;
            r.queueFloat.open();
            if (state.queueFilterTimer !== null) clearTimeout(state.queueFilterTimer);
            state.queueFilterTimer = setTimeout(() => {
                state!.queueFilterTimer = null;
                applyQueueFilter();
            }, INPUT_DEBOUNCE_MS);
        });
        const openQueueList = (): void => {
            if (!state || !state.selectedVpn) return;
            if (!state.queueCache.has(state.selectedVpn)) return;
            if (r.queueInput.value === '' || r.queueInput.value === state.selectedQueue) {
                const opts = r.queueList.querySelectorAll<HTMLElement>(
                    '.picker-dropdown-option:not(.picker-dropdown-empty)',
                );
                opts.forEach((opt) => { opt.style.display = ''; });
            }
            r.queueFloat.open();
        };
        r.queueInput.addEventListener('focus', openQueueList);
        r.queueInput.addEventListener('click', openQueueList);
        r.btnQueueRefresh.addEventListener('click', () => {
            if (!state || !state.selectedVpn) return;
            ensureCache(state.source).queues.delete(state.selectedVpn);
            state.queueCache.delete(state.selectedVpn);
            r.queueInput.value = '';
            r.queueList.innerHTML = '';
            void fetchQueues();
        });

        r.dialog.addEventListener('click', (e) => {
            const target = e.target as HTMLElement;
            if (!r.vpnInput.contains(target) && !r.vpnList.contains(target) && !r.btnVpnRefresh.contains(target)) {
                r.vpnFloat.close();
            }
            if (!r.queueInput.contains(target) && !r.queueList.contains(target) && !r.btnQueueRefresh.contains(target)) {
                r.queueFloat.close();
            }
        });
    }

    return { pick };
}
