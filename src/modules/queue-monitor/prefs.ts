/**
 * What the user chose for the Queue Monitor's table, kept in `localStorage` so
 * it outlasts the tab: the columns, and whether they are squeezed to fit the
 * window. Every storage access is guarded: without storage the defaults apply
 * and nothing is kept.
 */
import { logger } from '../../core/logger';

const log = logger.withTag('QueueMonitor');

/** The `localStorage` key of the chosen columns. */
export const COLUMNS_STORAGE_KEY = 'smu.queue-monitor.columns.v2';

/** The `localStorage` key of the Fit to window switch: `true` or `false`. */
export const FIT_STORAGE_KEY = 'smu.queue-monitor.fit.v1';

export interface TablePrefs {
    /** The saved choice, or the defaults when there is none or it is unreadable. */
    load(): Set<string>;
    save(chosen: ReadonlySet<string>): void;
    /** Whether Fit to window was left on; off when nothing readable is saved. */
    loadFit(): boolean;
    saveFit(fit: boolean): void;
}

/** The browser's localStorage, or null where the browser refuses it (storage disabled). */
function defaultStorage(): Storage | null {
    try {
        return globalThis.localStorage;
    } catch (e) {
        log.warn('localStorage is unavailable; the table choices are not kept:', e);
        return null;
    }
}

export function createTablePrefs(options: {
    /** Every column id that may be chosen; anything else in storage is dropped. */
    known: readonly string[];
    defaults: readonly string[];
    storage?: Storage | null;
}): TablePrefs {
    const { known, defaults } = options;
    const storage = options.storage === undefined ? defaultStorage() : options.storage;

    return {
        load() {
            if (!storage) return new Set(defaults);
            let raw: string | null;
            try {
                raw = storage.getItem(COLUMNS_STORAGE_KEY);
            } catch (e) {
                log.warn(`cannot read the saved columns (${COLUMNS_STORAGE_KEY}); using the defaults:`, e);
                return new Set(defaults);
            }
            if (raw === null) return new Set(defaults);
            try {
                const v: unknown = JSON.parse(raw);
                if (!Array.isArray(v) || !v.every(id => typeof id === 'string')) {
                    throw new Error('not a list of column ids');
                }
                return new Set(v.filter(id => known.includes(id)));
            } catch (e) {
                log.warn(`the saved columns (${COLUMNS_STORAGE_KEY}) are unreadable; using the defaults:`, e);
                return new Set(defaults);
            }
        },
        save(chosen) {
            if (!storage) return;
            try {
                storage.setItem(COLUMNS_STORAGE_KEY, JSON.stringify([...chosen]));
            } catch (e) {
                log.warn(`cannot save the chosen columns (${COLUMNS_STORAGE_KEY}); the choice is kept for this page only:`, e);
            }
        },
        loadFit() {
            if (!storage) return false;
            try {
                return storage.getItem(FIT_STORAGE_KEY) === 'true';
            } catch (e) {
                log.warn(`cannot read the saved Fit to window choice (${FIT_STORAGE_KEY}); it starts off:`, e);
                return false;
            }
        },
        saveFit(fit) {
            if (!storage) return;
            try {
                storage.setItem(FIT_STORAGE_KEY, String(fit));
            } catch (e) {
                log.warn(`cannot save the Fit to window choice (${FIT_STORAGE_KEY}); it is kept for this page only:`, e);
            }
        },
    };
}
