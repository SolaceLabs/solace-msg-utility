import { describe, it, expect, vi, afterEach } from 'vitest';
import { createColumnPrefs, COLUMNS_STORAGE_KEY } from '../../../src/modules/queue-monitor/prefs';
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
        const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage: memoryStorage() });
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
    });

    it('returns a fresh set of the defaults each time', () => {
        const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage: memoryStorage() });
        prefs.load().add('usage');
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
    });

    it('loads what was saved', () => {
        const storage = memoryStorage();
        createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage }).save(new Set(['usage']));
        expect(JSON.parse(storage.getItem(COLUMNS_STORAGE_KEY)!)).toEqual(['usage']);
        expect(createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage }).load()).toEqual(new Set(['usage']));
    });

    it('drops saved ids it does not know', () => {
        const storage = memoryStorage({ [COLUMNS_STORAGE_KEY]: JSON.stringify(['usage', 'gone', 'binds']) });
        expect(createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage }).load()).toEqual(new Set(['usage', 'binds']));
    });

    it('drops saved ids that are not columns of the table and keeps the others', () => {
        const storage = memoryStorage({ [COLUMNS_STORAGE_KEY]: JSON.stringify(['msgs', 'rx', 'avgTxBytes', 'ingress']) });
        const prefs = createColumnPrefs({ known: CHOOSABLE_COLUMNS.map(c => c.id), defaults: DEFAULT_COLUMNS, storage });
        expect(prefs.load()).toEqual(new Set(['msgs', 'ingress']));
    });

    it('keeps an empty saved choice: no optional columns', () => {
        const storage = memoryStorage();
        const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage });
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
        expect(createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage }).load()).toEqual(new Set(DEFAULTS));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('[QueueMonitor] the saved columns'), expect.any(Error));
    });

    it('falls back to the defaults, with a warn, when the read throws', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage: refusing() });
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot read the saved columns'), expect.any(DOMException));
    });

    it('swallows a failing write, with a warn', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage: refusing() });
        expect(() => prefs.save(new Set(['usage']))).not.toThrow();
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('cannot save the chosen columns'), expect.any(DOMException));
    });

    it('reads defaults and writes nothing when storage is null', () => {
        const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS, storage: null });
        prefs.save(new Set(['usage']));
        expect(prefs.load()).toEqual(new Set(DEFAULTS));
        expect(localStorage.getItem(COLUMNS_STORAGE_KEY)).toBeNull();
    });

    it("uses the browser's localStorage when no storage is given", () => {
        createColumnPrefs({ known: KNOWN, defaults: DEFAULTS }).save(new Set(['usage']));
        expect(JSON.parse(localStorage.getItem(COLUMNS_STORAGE_KEY)!)).toEqual(['usage']);
        expect(createColumnPrefs({ known: KNOWN, defaults: DEFAULTS }).load()).toEqual(new Set(['usage']));
    });

    it('keeps nothing, with a warn, when the browser refuses localStorage itself', () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;
        Object.defineProperty(globalThis, 'localStorage', {
            configurable: true,
            get() { throw new DOMException('denied', 'SecurityError'); },
        });
        try {
            const prefs = createColumnPrefs({ known: KNOWN, defaults: DEFAULTS });
            prefs.save(new Set(['usage']));
            expect(prefs.load()).toEqual(new Set(DEFAULTS));
            expect(warn).toHaveBeenCalledWith(expect.stringContaining('localStorage is unavailable'), expect.any(DOMException));
        } finally {
            Object.defineProperty(globalThis, 'localStorage', original);
        }
    });
});
