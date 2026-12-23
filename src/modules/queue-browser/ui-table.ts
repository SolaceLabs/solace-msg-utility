import { ui, NOTICE_TOAST_MS } from './ui-core.js';
import { state, getBrowser } from './state.js';
import { icons } from './constants.js';
import { escapeHtml, solaceErrorText } from '../../core/utils';
import { showToast } from '../../core/toast';
import { required } from '../../core/dom';
import { showPayload } from './features.js';
import { contentFileName } from './payload.js';
import { logger } from '../../core/logger';
import { canForward, canOperate } from '../../core/rbac';
import type { AppState, EventBus } from '../../core/types';
import type { PayloadMessage, StoredMessage } from './types.js';

const log = logger.withTag('queue-browser');

// ui-table.ts - Message List & Table Logic
// Initialized via initTable(eventBus, { appState }) to provide EventBus for
// delete events and the managed session for read-only rows and forwarding.

/** The vendor JSZip global, as far as the ZIP download uses it. */
declare const JSZip: new () => {
    file(name: string, data: Uint8Array | string): void;
    generateAsync(options: { type: 'blob' }): Promise<Blob>;
};

export function initTable(eventBus: EventBus, opts: { appState?: AppState } = {}) {

    /** A managed session's read-only row covers this queue on the connected VPN. */
    function rbacReadOnly(queueName: string): boolean {
        const s = opts.appState;
        const m = s?.managed;
        return !!m && !canOperate(m, m.broker, s!.selectedVpn ?? '', queueName);
    }

    const mayForward = () => canForward(opts.appState?.managed);
    /** Whether the rows on show were drawn with a Forward button. */
    let drawnWithForward = mayForward();

    ui.getSelectedMessageIds = function () {
        const els = ui.getElements();
        const checkedBoxes = Array.from<Element>(els.msgList.querySelectorAll('.msg-check:checked'));
        // Every checkbox sits in its message row.
        return checkedBoxes.map((cb: Element) => cb.closest('tr')!.dataset.id);
    };

    ui.createRowHtml = function (msg: StoredMessage) {
        const isReadOnly = state.currentQueuePermissions && state.currentQueuePermissions.READ_ONLY;
        const safeId = escapeHtml(msg.id);
        const safeDate = escapeHtml(msg.date);
        // Payload download buttons (content + full JSON) are omitted in the no-payload
        // flavor — the body is never decoded. Forward and Delete are left out by
        // the user's access only.
        const downloadBtns = showPayload()
            ? `<button class="btn-icon btn-download-content" title="Download Content (Payload)">${icons.downloadContent}</button>
                        <button class="btn-icon btn-download-full" title="Download Full Message (JSON)">${icons.downloadFull}</button>`
            : '';
        return `
            <tr data-id="${safeId}" class="clickable-row">
                <td class="row-checkbox"><input type="checkbox" class="msg-check"></td>
                <td>${safeId}</td>
                <td>${safeDate}</td>
                <td>${ui.formatBytes(msg.size)}</td>
                <td>
                    <div class="browser-actions">
                        ${downloadBtns}
                        ${mayForward() ? `<button class="btn-icon btn-forward-row" title="Forward Message">${icons.forward}</button>` : ''}
                        ${!isReadOnly ? `<button class="btn-icon btn-icon-danger btn-delete-row" title="Delete">${icons.delete}</button>` : ''}
                    </div>
                </td>
            </tr>
        `;
    };

    ui.attachRowListeners = function (tr: HTMLElement) {
        // createRowHtml gives every row its message's data-id.
        const id = tr.dataset.id!;
        // Row Click (Select)
        tr.addEventListener('click', (e: MouseEvent) => {
            const target = e.target as Element;
            if (target.closest('input') || target.closest('button')) return;
            ui.selectMessage(id);
        });

        // The four `if (msg)` guards below protect a state-find race: a click can land
        // after state.displayedMessages was filtered/cleared but before the row was
        // removed from the DOM. The handler holds the row's dataset.id but find()
        // returns undefined.
        // Download buttons exist only in the show-payload flavor; in the no-payload
        // flavor createRowHtml omitted them, so don't assert/wire them (required() throws).
        if (showPayload()) {
            required(tr, '.btn-download-content').addEventListener('click', (e) => {
                e.stopPropagation();
                const msg = state.displayedMessages.find((m: StoredMessage) => m.id === id);
                if (msg) ui.downloadMessageContent(msg);
            });
            required(tr, '.btn-download-full').addEventListener('click', (e) => {
                e.stopPropagation();
                const msg = state.displayedMessages.find((m: StoredMessage) => m.id === id);
                if (msg) ui.downloadMessageFull(msg);
            });
        }
        required(tr, '.msg-check').addEventListener('change', ui.updateCounts);

        // Forward button -- only emitted by createRowHtml when the user may forward.
        const btnForward = tr.querySelector('.btn-forward-row');
        if (btnForward) {
            btnForward.addEventListener('click', (e) => {
                e.stopPropagation();
                const msg = state.displayedMessages.find((m: StoredMessage) => m.id === id);
                if (msg) ui.showForwardModal(msg);
            });
        }

        // Delete button — only emitted by createRowHtml when the queue isn't READ_ONLY.
        const btnDel = tr.querySelector('.btn-delete-row');
        if (btnDel) {
            btnDel.addEventListener('click', (e) => {
                e.stopPropagation();
                eventBus.emit('app:message-delete', { id });
            });
        }
    };

    ui.renderList = function () {
        const els = ui.getElements();

        // Reset Check All
        els.checkAll.checked = false;
        drawnWithForward = mayForward();

        // Build all rows off-DOM in a single reflow-free pass, attach listeners
        // while the nodes are still detached, then swap the tbody contents in one
        // operation. Meaningfully faster than innerHTML + re-query + forEach when
        // the list is large. For pathological sizes (>1K messages) virtual
        // scrolling would still be required — tracked as 3.3 long-term fix.
        const fragment = document.createDocumentFragment();
        const temp = document.createElement('tbody');
        temp.innerHTML = state.displayedMessages.map((msg: StoredMessage) => ui.createRowHtml(msg)).join('');
        const rows = Array.from(temp.children) as HTMLElement[];
        rows.forEach((tr) => {
            ui.attachRowListeners(tr);
            fragment.appendChild(tr);
        });

        els.msgList.innerHTML = '';
        els.msgList.appendChild(fragment);

        ui.updateCounts();
    };

    /**
     * The managed session was read again. The rows are drawn anew only when it
     * changed whether the user may forward: drawing them clears the ticks. The
     * message open in Message Details stays marked.
     */
    ui.applyForwardAccess = function () {
        if (mayForward() === drawnWithForward) return;
        const { msgList } = ui.getElements();
        const open = msgList.querySelector('tr.selected')?.dataset.id;
        ui.renderList();
        msgList.querySelectorAll('tr').forEach((tr: HTMLElement) => tr.classList.toggle('selected', tr.dataset.id === open));
    };

    ui.addMessageRow = function (msg: StoredMessage) {
        const els = ui.getElements();

        const temp = document.createElement('tbody');
        temp.innerHTML = ui.createRowHtml(msg);
        // createRowHtml always emits exactly one <tr>
        const tr = temp.firstElementChild as HTMLElement;
        ui.attachRowListeners(tr);
        els.msgList.appendChild(tr);
        tr.style.animation = 'highlight-fade 2s';
        ui.updateCounts();
    };

    ui.removeMessageRow = function (msgId: string) {
        const els = ui.getElements();

        const tr = els.msgList.querySelector(`tr[data-id="${msgId}"]`);
        if (tr) {
            tr.remove();
            ui.updateCounts();

            // If selected, clear details
            if (els.detailId.textContent === msgId.toString()) {
                ui.clearDetails();
            }
        }
    };

    ui.updateCounts = function () {
        const els = ui.getElements();
        els.countTotal.textContent = state.allMessages.length;
        els.countDisplayed.textContent = state.displayedMessages.length;

        const checked = els.msgList.querySelectorAll('.msg-check:checked').length;
        els.countSelected.textContent = checked;

        const hasSelection = checked > 0;
        const isReadOnly = state.currentQueuePermissions && state.currentQueuePermissions.READ_ONLY;

        // Download buttons are removed in the no-payload flavor.
        if (showPayload()) {
            els.btnBrowserDownloadContent.disabled = !hasSelection;
            els.btnBrowserDownloadFull.disabled = !hasSelection;
        }
        els.btnBrowserForward.classList.toggle('hidden', !mayForward());
        els.btnBrowserForward.disabled = (checked === 0);

        if (isReadOnly) {
            els.btnBrowserDelete.classList.add('hidden');
        } else {
            els.btnBrowserDelete.classList.remove('hidden');
            els.btnBrowserDelete.disabled = !hasSelection;
        }
    };

    ui.updatePermissionUI = function (queueName: string) {
        const els = ui.getElements();

        let perms: string | null = null;
        const browser = getBrowser(queueName);
        const consumer = browser ? browser._messageConsumer : null;
        perms = consumer ? consumer._permissions : null;

        // Downgrade only: the broker's own permission, made read-only by a
        // managed session's read-only row; a row never upgrades a queue the
        // broker keeps read-only.
        const managedReadOnly = rbacReadOnly(queueName);
        const isReadOnly = perms === 'READ_ONLY' || managedReadOnly;

        state.currentQueuePermissions = isReadOnly ? { READ_ONLY: true } : { READ_ONLY: false };

        if (perms || managedReadOnly) {
            els.hdrPermissions.classList.remove('hidden');
            if (isReadOnly) {
                els.hdrPermissions.textContent = 'Read-Only';
                els.hdrPermissions.className = 'badge badge-outline-warning';
            } else {
                els.hdrPermissions.textContent = 'Read-Write';
                els.hdrPermissions.className = 'badge badge-outline-success';
            }
        } else {
            els.hdrPermissions.classList.add('hidden');
            state.currentQueuePermissions = null;
        }

        ui.renderList();
        ui.updateCounts();
    };

    ui.downloadMessagesZip = async function (type: string) {
        if (!window.JSZip) {
            showToast('Cannot create the ZIP: the JSZip library is not loaded.', 'error', NOTICE_TOAST_MS);
            return;
        }

        // Get Checked Messages. The download buttons stay disabled until a row is
        // selected (updateCounts), so an empty match only follows a row that left
        // the view after it was checked.
        const ids = ui.getSelectedMessageIds();
        const msgs = state.displayedMessages.filter((m: StoredMessage) => ids.includes(String(m.id)));

        if (msgs.length === 0) return;

        const zip = new JSZip();
        const now = new Date();
        const pad = (n: number) => n.toString().padStart(2, '0');
        const timestamp = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}-${pad(now.getHours())}-${pad(now.getMinutes())}-${pad(now.getSeconds())}`;

        // type is one of 'content' | 'full' — only call sites are ui-events.ts which
        // pass those literals. A binary attachment, map or stream goes in as its
        // original bytes; any other body as its text (set in service-events.onMessage;
        // '' when empty). Each entry takes the name Download Content suggests.
        let zipFilename = '';
        if (type === 'content') {
            zipFilename = `solace-messages-content-${timestamp}.zip`;
            msgs.forEach((msg: PayloadMessage) => {
                zip.file(contentFileName(msg), msg.bytes ?? msg.content);
            });
        } else {
            zipFilename = `solace-messages-full-${timestamp}.zip`;
            msgs.forEach((msg: PayloadMessage) => {
                const fullObj = ui.getFullMessageJson(msg);
                const filename = `solace-message-${msg.id.replace(/[^a-zA-Z0-9-_]/g, '')}-full.json`;
                zip.file(filename, JSON.stringify(fullObj, null, 2));
            });
        }

        try {
            const content = await zip.generateAsync({ type: 'blob' });
            ui.triggerDownloadBlob(content, zipFilename);
        } catch (err) {
            log.error('Failed to generate ZIP', err);
            showToast(`Could not create the ZIP: ${solaceErrorText(err, 'unknown error')}`, 'error', NOTICE_TOAST_MS);
        }
    };
}
