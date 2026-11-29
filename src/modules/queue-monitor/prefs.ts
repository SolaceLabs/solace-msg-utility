/**
 * The columns the user chose in the Queue Monitor, kept in `localStorage` so
 * the choice outlasts the tab. Every storage access is guarded: without
 * storage the defaults apply and nothing is kept.
 */
import { logger } from '../../core/logger';

const log = logger.withTag('QueueMonitor');

/** The `localStorage` key of the chosen columns. */
export const COLUMNS_STORAGE_KEY = 'smu.queue-monitor.columns.v1';

export interface ColumnPrefs {
    /** The saved choice, or the defaults when there is none or it is unreadable. */
    load(): Set<string>;
    save(chosen: ReadonlySet<string>): void;
}

/** The browser's localStorage, or null where the browser refuses it (storage disabled). */
function defaultStorage(): Storage | null {
    try {
        return globalThis.localStorage;
    } catch (e) {
        log.warn('localStorage is unavailable; the column choice is not kept:', e);
        return null;
    }
}

export function createColumnPrefs(options: {
    /** Every column id that may be chosen; anything else in storage is dropped. */
    known: readonly string[];
    defaults: readonly string[];
    storage?: Storage | null;
}): ColumnPrefs {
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
    };
}
