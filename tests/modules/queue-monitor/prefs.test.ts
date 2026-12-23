import { describe, it, expect, vi, afterEach } from 'vitest';
import { createTablePrefs, COLUMNS_STORAGE_KEY, FIT_STORAGE_KEY } from '../../../src/modules/queue-monitor/prefs';
import { CHOOSABLE_COLUMNS, DEFAULT_COLUMNS } from '../../../src/modules/queue-monitor/table';

const KNOWN = ['msgs', 'usage', 'binds'];
const DEFAULTS = ['msgs', 'binds'];

/** A storage over a plain map, standing in for localStorage. */
function memoryStorage(initial: Record<string, string> = {}): Storage {
    const map = new Map(Object.entries(initial));
    return {
        get length() { return map.size; },
        clear: () => map.clear(),
        getItem: k => map.get(k) ?? null,
        key: i => [...map.keys()][i] ?? null,
        removeItem: k => { map.delete(k); },
        setItem: (k, v) => { map.set(k, v); },
    };
}

function refusing(): Storage {
    const refuse = (): never => { throw new DOMException('denied', 'SecurityError'); };
    return { ...memoryStorage(), getItem: refuse, setItem: refuse };
}

afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
});

describe('queue-monitor/prefs', () => {
    it('loads the defaults when nothing is saved', () => {
        const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage: memoryStorage() });
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
    });

    it('returns a fresh set of the defaults each time', () => {
        const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage: memoryStorage() });
        prefs.load().add('usage');
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
    });

    it('loads what was saved', () => {
        const storage = memoryStorage();
        createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage }).save(new Set(['usage']));
        expect(JSON.parse(storage.getItem(COLUMNS_STORAGE_KEY)!)).toEqual(['usage']);
        expect(createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage }).load()).toEqual(new Set(['usage']));
    });

    it('drops saved ids it does not know', () => {
        const storage = memoryStorage({ [COLUMNS_STORAGE_KEY]: JSON.stringify(['usage', 'gone', 'binds']) });
        expect(createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage }).load()).toEqual(new Set(['usage', 'binds']));
    });

    it('drops saved ids that are not columns of the table and keeps the others', () => {
        const storage = memoryStorage({ [COLUMNS_STORAGE_KEY]: JSON.stringify(['msgs', 'rx', 'avgTxBytes', 'status']) });
        const prefs = createTablePrefs({ known: CHOOSABLE_COLUMNS.map(c => c.id), defaults: DEFAULT_COLUMNS, storage });
        expect(prefs.load()).toEqual(new Set(['msgs', 'status']));
    });

    it('keeps an empty saved choice: no optional columns', () => {
        const storage = memoryStorage();
        const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage });
        prefs.save(new Set());
        expect(prefs.load()).toEqual(new Set());
    });

    it.each([
        ['corrupt JSON', '{not json'],
        ['an object', '{"msgs":true}'],
        ['null', 'null'],
        ['a list holding a non-string', '["msgs", 3]'],
    ])('falls back to the defaults, with a warn, when the saved value is %s', (_label, raw) => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const storage = memoryStorage({ [COLUMNS_STORAGE_KEY]: raw });
        expect(createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage }).load()).toEqual(new Set(DEFAULTS));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('[QueueMonitor] the saved columns'), expect.any(Error));
    });

    it('falls back to the defaults, with a warn, when the read throws', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage: refusing() });
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot read the saved columns'), expect.any(DOMException));
    });

    it('swallows a failing write, with a warn', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage: refusing() });
        expect(() => prefs.save(new Set(['usage']))).not.toThrow();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot save the chosen columns'), expect.any(DOMException));
    });

    it('reads defaults and writes nothing when storage is null', () => {
        const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage: null });
        prefs.save(new Set(['usage']));
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
        expect(localStorage.getItem(COLUMNS_STORAGE_KEY)).toBeNull();
    });

    it("uses the browser's localStorage when no storage is given", () => {
        createTablePrefs({ known: KNOWN, defaults: DEFAULTS }).save(new Set(['usage']));
        expect(JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY)!)).toEqual(['usage']);
        expect(createTablePrefs({ known: KNOWN, defaults: DEFAULTS }).load()).toEqual(new Set(['usage']));
    });

    it('keeps nothing, with a warn, when the browser refuses localStorage itself', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
        Object.defineProperty(globalThis, 'localStorage', {
            configurable: true,
            get() { throw new DOMException('denied', 'SecurityError'); },
        });
        try {
            const prefs = createTablePrefs({ known: KNOWN, defaults: DEFAULTS });
            prefs.save(new Set(['usage']));
            expect(prefs.load()).toEqual(new Set(DEFAULTS));
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('localStorage is unavailable'), expect.any(DOMException));
        } finally {
            Object.defineProperty(globalThis, 'localStorage', original);
        }
    });

    describe('Fit to window', () => {
        const prefsOver = (storage: Storage | null) => createTablePrefs({ known: KNOWN, defaults: DEFAULTS, storage });

        it('starts off, and loads what was saved', () => {
            const storage = memoryStorage();
            expect(prefsOver(storage).loadFit()).toBe(false);

            prefsOver(storage).saveFit(true);
            expect(storage.getItem(FIT_STORAGE_KEY)).toBe('true');
            expect(prefsOver(storage).loadFit()).toBe(true);

            prefsOver(storage).saveFit(false);
            expect(prefsOver(storage).loadFit()).toBe(false);
        });

        it('is off for a saved value it cannot read, and leaves the column choice alone', () => {
            const storage = memoryStorage({ [FIT_STORAGE_KEY]: 'perhaps', [COLUMNS_STORAGE_KEY]: '["usage"]' });
            expect(prefsOver(storage).loadFit()).toBe(false);
            prefsOver(storage).saveFit(true);
            expect(prefsOver(storage).load()).toEqual(new Set(['usage']));
        });

        it('is off, with a warn, when the read throws, and swallows a failing write', () => {
            const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
            const prefs = prefsOver(refusing());
            expect(prefs.loadFit()).toBe(false);
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot read the saved Fit to window choice'), expect.any(DOMException));
            expect(() => prefs.saveFit(true)).not.toThrow();
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot save the Fit to window choice'), expect.any(DOMException));
        });

        it('is off and writes nothing when storage is null', () => {
            const prefs = prefsOver(null);
            prefs.saveFit(true);
            expect(prefs.loadFit()).toBe(false);
            expect(localStorage.getItem(FIT_STORAGE_KEY)).toBeNull();
        });
    });
});
