import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createManagedSettings, SETTINGS_STORAGE_KEY } from '../../../src/modules/connections/managed-settings';
import { DEFAULT_MAX_MESSAGES_PER_QUEUE } from '../../../src/core/connections/defaults';
import { loadModuleDOM } from '../../helpers/loadModuleDOM';
import { required } from '../../../src/core/dom';

const DEFAULTS = { maxMessagesPerQueue: DEFAULT_MAX_MESSAGES_PER_QUEUE, clientNameId: '' };

/** The settings wired on the real Provisioned template. */
function setup() {
    const container = loadModuleDOM('connections', 'managed');
    const settings = createManagedSettings(container);
    // The panel is on show whenever its gear can be pressed (openModal skips hidden ones).
    required(container, '#conn-panel-managed').classList.remove('hidden');
    const q = <T extends HTMLElement = HTMLElement>(sel: string) => required<T>(container, sel);
    return {
        settings,
        dialog: q<HTMLDialogElement>('#managed-settings-modal'),
        cap: q<HTMLInputElement>('#managed-max-messages'),
        capError: q('#managed-max-messages-error'),
        id: q<HTMLInputElement>('#managed-client-name-id'),
        idError: q('#managed-client-name-id-error'),
        open: () => q('#btn-managed-settings').click(),
        save: () => q('#btn-managed-settings-save').click(),
        cancel: () => q('#btn-managed-settings-cancel').click(),
        close: () => q('#btn-managed-settings-close').click(),
    };
}

const store = (value: unknown) => localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(value));
const saved = () => localStorage.getItem(SETTINGS_STORAGE_KEY);
const toasts = (kind: string) => [...document.querySelectorAll(`#toast-container .toast--${kind}`)].map(t => t.textContent);

const warn = vi.fn();

beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(warn);
    const toastHost = document.createElement('div');
    toastHost.id = 'toast-container';
    document.body.appendChild(toastHost);
});

describe('connections/managed-settings -- stored values', () => {
    it('starts at the defaults, quietly, when nothing is stored', () => {
        expect(setup().settings.current()).toEqual(DEFAULTS);
        expect(warn).not.toHaveBeenCalled();
    });

    it('takes what is stored', () => {
        store({ maxMessagesPerQueue: 500, clientNameId: 'desk-7' });
        expect(setup().settings.current()).toEqual({ maxMessagesPerQueue: 500, clientNameId: 'desk-7' });
        expect(warn).not.toHaveBeenCalled();
    });

    it('takes a stored cap alone, without a warning', () => {
        store({ maxMessagesPerQueue: 500 });
        expect(setup().settings.current()).toEqual({ ...DEFAULTS, maxMessagesPerQueue: 500 });
        expect(warn).not.toHaveBeenCalled();
    });

    it('takes a stored blank identifier, and a missing field takes its default without a warning', () => {
        store({ clientNameId: '' });
        expect(setup().settings.current()).toEqual(DEFAULTS);
        expect(warn).not.toHaveBeenCalled();
    });

    it.each(['{not json', '5', 'null'])('falls back and warns when the stored text is %s', (raw) => {
        localStorage.setItem(SETTINGS_STORAGE_KEY, raw);
        expect(setup().settings.current()).toEqual(DEFAULTS);
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it.each([0, 10001, 1.5, '50', null])('a stored cap of %s falls back, and the identifier is kept', (cap) => {
        store({ maxMessagesPerQueue: cap, clientNameId: 'desk-7' });
        expect(setup().settings.current()).toEqual({ ...DEFAULTS, clientNameId: 'desk-7' });
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it.each(['has space', 'a'.repeat(101), 7, null])('a stored identifier of %s falls back, and the cap is kept', (id) => {
        store({ maxMessagesPerQueue: 500, clientNameId: id });
        expect(setup().settings.current()).toEqual({ ...DEFAULTS, maxMessagesPerQueue: 500 });
        expect(warn).toHaveBeenCalledTimes(1);
    });

    it('starts at the defaults and warns when storage cannot be read', () => {
        vi.mocked(localStorage.getItem).mockImplementation(() => { throw new Error('blocked'); });
        expect(setup().settings.current()).toEqual(DEFAULTS);
        expect(warn).toHaveBeenCalledTimes(1);
    });
});

describe('connections/managed-settings -- the dialog', () => {
    it('opens with the values in use and no errors, the cap box focused', () => {
        store({ maxMessagesPerQueue: 500, clientNameId: 'desk-7' });
        const ui = setup();
        ui.open();
        expect(ui.dialog.open).toBe(true);
        expect([ui.cap.value, ui.id.value]).toEqual(['500', 'desk-7']);
        expect(document.activeElement).toBe(ui.cap);
    });

    it('Save applies and stores valid values, says when they apply, and closes', () => {
        const ui = setup();
        ui.open();
        ui.cap.value = '250';
        ui.id.value = '  desk-7 ';
        ui.save();
        expect(ui.settings.current()).toEqual({ maxMessagesPerQueue: 250, clientNameId: 'desk-7' });
        expect(JSON.parse(saved()!)).toEqual({ maxMessagesPerQueue: 250, clientNameId: 'desk-7' });
        expect(toasts('ok')).toEqual(['Session settings saved. They apply at the next connect.']);
        expect(ui.dialog.open).toBe(false);
    });

    it.each([
        ['0', 'desk-7', ['Must be at least 1.', '']],
        ['250', 'no spaces here', ['', 'Allowed: letters, digits, and !@#$%^&*-=_+/.,']],
        ['', 'no spaces here', ['Must be a whole number.', 'Allowed: letters, digits, and !@#$%^&*-=_+/.,']],
    ])('Save with cap "%s" and identifier "%s" shows why, and applies and stores nothing', (cap, id, errors) => {
        const ui = setup();
        ui.open();
        ui.cap.value = cap;
        ui.id.value = id;
        ui.save();
        expect([ui.capError.textContent, ui.idError.textContent]).toEqual(errors);
        expect(ui.dialog.open).toBe(true);
        expect(ui.settings.current()).toEqual(DEFAULTS);
        expect(saved()).toBeNull();
        expect(toasts('ok')).toEqual([]);
    });

    it.each([
        ['Cancel', (ui: ReturnType<typeof setup>) => ui.cancel()],
        ['the X', (ui: ReturnType<typeof setup>) => ui.close()],
        // Esc closes a native modal dialog in the browser; jsdom does not, so
        // the test makes the same close() call.
        ['Esc', (ui: ReturnType<typeof setup>) => ui.dialog.close()],
        // A click on the backdrop targets the dialog, outside its box (which
        // is all zeros in jsdom).
        ['a backdrop click', (ui: ReturnType<typeof setup>) => ui.dialog.dispatchEvent(new MouseEvent('click', { clientX: 5, clientY: 5 }))],
    ])('%s discards the edits', (_what, leave) => {
        const ui = setup();
        ui.open();
        ui.cap.value = '0';
        ui.id.value = 'edited';
        ui.save();
        leave(ui);
        expect(ui.dialog.open).toBe(false);
        expect(ui.settings.current()).toEqual(DEFAULTS);
        expect(saved()).toBeNull();
        ui.open();
        expect([ui.cap.value, ui.id.value, ui.capError.textContent]).toEqual([String(DEFAULT_MAX_MESSAGES_PER_QUEUE), '', '']);
    });

    it('values that cannot be stored still apply, and an error toast says what to do', () => {
        const ui = setup();
        vi.mocked(localStorage.setItem).mockImplementation(() => { throw new Error('quota'); });
        ui.open();
        ui.cap.value = '250';
        ui.save();
        expect(ui.settings.current().maxMessagesPerQueue).toBe(250);
        expect(toasts('error')).toEqual([expect.stringContaining('allow site storage or free some space')]);
        expect(toasts('ok')).toEqual([]);
        expect(ui.dialog.open).toBe(false);
        expect(warn).toHaveBeenCalledTimes(1);
    });
});
