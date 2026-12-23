/**
 * The Provisioned page's Session Settings (managed entry only): Max Messages
 * per Queue and Client Name Identifier, their dialog, and where they are kept.
 *
 * The values live in this closure, and `current()` is all a connect reads, so
 * only a saved, valid value ever reaches one. They are kept in `localStorage`
 * under their own key, apart from the Direct form's saved settings. Neither is
 * an address or a secret, so they are stored as plain JSON.
 */
import { required, attachBackdropClose, openModal } from '../../core/dom';
import { showToast } from '../../core/toast';
import { logger } from '../../core/logger';
import { DEFAULT_MAX_MESSAGES_PER_QUEUE } from '../../core/connections/defaults';
import {
    clientNameIdProblem, createClientNameIdField, createMaxMessagesField, maxMessagesProblem,
} from './session-fields';

const log = logger.withTag('Connections');

/** The `localStorage` key of the saved session settings. */
export const SETTINGS_STORAGE_KEY = 'smu.connections.provisioned-settings.v1';

/** How long the "could not save" toast stays up: it says what to do. */
const SAVE_FAILURE_TOAST_MS = 8000;

export interface SessionSettings {
    maxMessagesPerQueue: number;
    /** '' means a fresh identifier at each connect. */
    clientNameId: string;
}

export interface ManagedSettings {
    /** The values a connect uses now. */
    current(): Readonly<SessionSettings>;
}

/** The saved values; each one that is missing or not valid takes its default. */
function load(): SessionSettings {
    const values: SessionSettings = { maxMessagesPerQueue: DEFAULT_MAX_MESSAGES_PER_QUEUE, clientNameId: '' };
    let stored: Partial<Record<keyof SessionSettings, unknown>>;
    try {
        const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
        if (raw === null) return values;
        const parsed: unknown = JSON.parse(raw);
        if (typeof parsed !== 'object' || parsed === null) throw new Error('not a set of settings');
        stored = parsed as typeof stored;
    } catch (e) {
        log.warn(`cannot read the saved session settings (${SETTINGS_STORAGE_KEY}); using the defaults:`, e);
        return values;
    }

    const { maxMessagesPerQueue: cap, clientNameId: id } = stored;
    if (typeof cap === 'number' && maxMessagesProblem(String(cap)) === null) {
        values.maxMessagesPerQueue = cap;
    } else if (cap !== undefined) {
        log.warn(`the saved Max Messages per Queue is not valid; using ${DEFAULT_MAX_MESSAGES_PER_QUEUE}`);
    }
    if (typeof id === 'string' && (id === '' || clientNameIdProblem(id) === null)) {
        values.clientNameId = id;
    } else if (id !== undefined) {
        log.warn('the saved Client Name Identifier is not valid; one is generated at each connect');
    }
    return values;
}

/** Wire the gear button and the Session Settings dialog of `index.managed.html`. */
export function createManagedSettings(container: HTMLElement): ManagedSettings {
    const dialog = required<HTMLDialogElement>(container, '#managed-settings-modal');
    const capInput = required<HTMLInputElement>(container, '#managed-max-messages');
    const idInput = required<HTMLInputElement>(container, '#managed-client-name-id');
    const capField = createMaxMessagesField(capInput, required(container, '#managed-max-messages-error'));
    const idField = createClientNameIdField(idInput, required(container, '#managed-client-name-id-error'), { blank: 'allow' });

    let values = load();

    /** Show the values in use: whatever an earlier opening left unsaved is gone. */
    function open(): void {
        capInput.value = String(values.maxMessagesPerQueue);
        idInput.value = values.clientNameId;
        capField.clear();
        idField.clear();
        openModal(dialog);
    }

    function save(): void {
        // Both are checked, so each box shows its own error.
        const maxMessagesPerQueue = capField.validate();
        const clientNameId = idField.validate();
        if (maxMessagesPerQueue === null || clientNameId === null) return;
        values = { maxMessagesPerQueue, clientNameId };
        try {
            localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(values));
            showToast('Session settings saved. They apply at the next connect.', 'ok');
        } catch (e) {
            log.warn(`cannot save the session settings (${SETTINGS_STORAGE_KEY}); they are kept for this page only:`, e);
            showToast('Could not save the session settings in this browser. They apply at the next connect, until the page is reloaded. '
                + 'To keep them, allow site storage or free some space, then save again.', 'error', SAVE_FAILURE_TOAST_MS);
        }
        dialog.close();
    }

    required(container, '#btn-managed-settings').addEventListener('click', open);
    required(container, '#btn-managed-settings-save').addEventListener('click', save);
    required(container, '#btn-managed-settings-cancel').addEventListener('click', () => dialog.close());
    required(container, '#btn-managed-settings-close').addEventListener('click', () => dialog.close());
    attachBackdropClose(dialog);

    return { current: () => values };
}
