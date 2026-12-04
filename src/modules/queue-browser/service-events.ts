import { state, ingestMessage, getMessages, shouldShowMessage } from './state.js';
import { ui, NOTICE_TOAST_MS } from './ui-core.js';
import { showPayload } from './features.js';
import { attachmentBytes, classifyAttachment } from './payload.js';
import { decodeSdt, toYaml } from './sdt.js';
import { showToast } from '../../core/toast';
import { errMessage, solaceErrorText } from '../../core/utils';
import { logger } from '../../core/logger';
import type { SdkField, SdkMessage, SdkNamespace, StoredMessage, StoredPayload } from './types.js';

const log = logger.withTag('queue-browser');

declare const solace: SdkNamespace;

/**
 * Table-driven extraction of the Solace SDK's "standard" message properties.
 * Each entry is `[display-key, getter]`. The getter returns either the value to
 * store or `undefined` to skip; the caller wraps every invocation in a single
 * try/catch so any SDK getter that's missing or throws (common for older message
 * subtypes) is silently omitted rather than aborting the whole extraction.
 *
 * Per-field truthiness rules:
 *   - Priority returns 0 (valid priority) but skips `null`
 *   - Delivery Mode translates the numeric enum to a readable label
 *   - Everything else skips falsy values ('', 0, null, undefined)
 */
const STANDARD_PROPERTY_GETTERS: Array<[string, (m: SdkMessage) => unknown]> = [
    ['App Msg Id', m => m.getApplicationMessageId() || undefined],
    ['Cache Id', m => m.getCacheRequestId() || undefined],
    ['Corr Id', m => m.getCorrelationId() || undefined],
    ['Delivery Count', m => m.getDeliveryCount() || undefined],
    ['Delivery Mode', m => {
        const dm = m.getDeliveryMode();
        return dm === 0 ? 'DIRECT' : dm === 1 ? 'PERSISTENT' : dm === 2 ? 'NON_PERSISTENT' : 'UNKNOWN';
    }],
    ['HTTP Encoding', m => m.getHttpContentEncoding() || undefined],
    ['HTTP Type', m => m.getHttpContentType() || undefined],
    ['Priority', m => {
        const p = m.getPriority();
        return p != null ? p : undefined;
    }],
    ['Reply To', m => m.getReplyTo()?.toString() || undefined],
    ['Sender Id', m => m.getSenderId() || undefined],
    ['SeqNumber', m => m.getSequenceNumber() || undefined],
    ['TTL', m => m.getTimeToLive() || undefined],
    ['TopicSeqNum', m => m.getTopicSequenceNumber() || undefined],
    // Boolean flags — getter returns `true` when set, `undefined` otherwise so the
    // ingest filter drops false flags before they reach msgProperties. createTag
    // then renders these as bare labels (no `= value`).
    ['AcknowledgeImmediately', m => m.isAcknowledgeImmediately() || undefined],
    ['DeliverToOne', m => m.isDeliverToOne() || undefined],
    ['DiscardIndication', m => m.isDiscardIndication() || undefined],
    ['DMQEligible', m => m.isDMQEligible() || undefined],
    ['ElidingEligible', m => m.isElidingEligible() || undefined],
    ['Redelivered', m => m.isRedelivered() || undefined],
    ['ReplyMessage', m => m.isReplyMessage() || undefined],
];

/**
 * The body as the payload flavor stores it: `content` is what the details pane
 * shows; a binary attachment also keeps its original `bytes`, and `binary`
 * marks a payload that is not text (see payload.ts). A map or stream keeps
 * its wire bytes in `bytes` (what Download Content saves), its decoded value
 * in `sdt`, and shows as YAML: text the body filter and Copy Content use.
 * `contentType` is the publisher's HTTP Content-Type, a hint for the
 * text/binary verdict.
 */
function extractPayload(msg: SdkMessage, contentType: string | undefined): StoredPayload {
    let sdtCnt: SdkField;
    try {
        sdtCnt = msg.getSdtContainer();
        if (sdtCnt !== null && sdtCnt.getType() !== solace.SDTFieldType.STRING) {
            const sdt = decodeSdt(sdtCnt, solace);
            return { content: toYaml(sdt), bytes: attachmentBytes(msg.getBinaryAttachment()), binary: false, sdt };
        }
    } catch (e) {
        // One body the SDK cannot parse: show its bytes, and browse on. (The SDK
        // finds a container only in a non-empty attachment, so the bytes are there.)
        log.warn(`A map or stream body could not be decoded (${errMessage(e)}); showing its bytes`);
        return classifyAttachment(attachmentBytes(msg.getBinaryAttachment()), contentType);
    }
    if (sdtCnt !== null) return { content: sdtCnt.getValue(), binary: false };
    const attachment = msg.getBinaryAttachment();
    if (attachment) return classifyAttachment(attachmentBytes(attachment), contentType);
    // getXmlContent() is the SDK's raw string in every profile (the wire bytes, one char
    // per byte, so UTF-8 XML arrives as mojibake); getXmlContentDecoded() would hand back
    // text but lose the original bytes. Route it through the attachment path instead.
    const xml = msg.getXmlContent();
    if (xml) return classifyAttachment(attachmentBytes(xml), contentType);
    return { content: '', binary: false };
}

/**
 * Queue Browser service events.
 * Factory — no window.App references.
 * Uses wire() to receive a reference to service.disconnectBrowser (breaks circular dep).
 */
export function createServiceEvents() {
    let _disconnectBrowser: ((q: string) => void) | null = null;

    function wire(deps: { disconnectBrowser: (q: string) => void }) {
        _disconnectBrowser = deps.disconnectBrowser;
    }

    function onBrowserUp(queueName: string) {
        log.info(`Browser UP for queue=${queueName}`);

        // Finalize Bind in UI
        ui.addQueueToDropdown(queueName);

        // Clear Input on success if matching
        const els = ui.getElements();
        if (els.inputBind.value.trim() === queueName) {
            els.inputBind.value = '';
        }

        if (state.currentQueue === queueName) {
            ui.showBrowserError(null);
        }

        // Confirm to the user that the bind succeeded. Fires for every entry path —
        // manual bind input, "Open in Browser" from Discovery, or any future caller
        // — because this is the single UP_NOTICE handler for the SDK's browser events.
        showToast(`Queue "${queueName}" bound`, 'ok');
    }

    // Free a binding's slot through the service (disconnect + drop its store).
    // wire() is always called before any browser can connect, so _disconnectBrowser
    // is guaranteed non-null here. Throw to surface missing wire() calls early.
    function dropBrowser(queueName: string) {
        if (!_disconnectBrowser) throw new Error('wire() not called before a browser event');
        _disconnectBrowser(queueName);
    }

    function onConnectFailed(queueName: string, err: unknown) {
        log.error(`Connect failed for queue=${queueName}`, err);
        const reason = solaceErrorText(err, 'Unknown Error');

        // Show Inline Error for binding
        ui.showBindError(`Connection Failed: ${reason}`);

        // If active view
        if (state.currentQueue === queueName) {
            ui.showBrowserError(`Connection Failed: ${reason}`);
        }

        // Cleanup browser instance so it can be retried.
        dropBrowser(queueName);
    }

    function onBrowserDown(queueName: string, err: unknown) {
        log.error(`Browser down for queue=${queueName}`, err);
        // A DOWN for a queue that is no longer bound (unbound, or cleared with the
        // session) is stale: there is no slot to free and nothing to tell the user.
        if (!state.browserInstances.has(queueName)) return;

        // The SDK re-binds by itself on retryable conditions and fires UP again.
        // DOWN_ERROR means the broker ended the binding for good (permissions
        // changed, egress disabled, queue deleted, admin unbind): free its slot,
        // drop it from the bound list (moving the view on if it is on screen) and
        // tell the user to bind it again.
        dropBrowser(queueName);
        ui.removeBoundQueue(queueName);
        showToast(
            `Queue "${queueName}" was disconnected: ${solaceErrorText(err, 'no reason given')}. Bind it again to continue.`,
            'warn',
            NOTICE_TOAST_MS,
        );
    }

    function onGmDisabled(queueName: string) {
        log.error(`Guaranteed messaging disabled for queue=${queueName}`);
        if (state.currentQueue === queueName) {
            ui.showBrowserError('Guaranteed Messaging is disabled on the broker.');
        }
    }

    function onMessage(queueName: string, msg: SdkMessage) {
        let typeStr = 'Message';
        try {
            if (msg.getType() === solace.MessageType.TEXT) typeStr = 'Text';
            else if (msg.getType() === solace.MessageType.BINARY) typeStr = 'Binary';
            else if (msg.getType() === solace.MessageType.MAP) typeStr = 'Map';
            else if (msg.getType() === solace.MessageType.STREAM) typeStr = 'Stream';
        } catch (e) {
            log.warn(`Failed to determine message type on queue=${queueName}`, e);
        }

        // TIMESTAMP Handling - Sender Timestamp preference
        let dateStr = 'N/A';
        let dateMs: number | null = null;
        try {
            const ts = msg.getSenderTimestamp();
            if (ts) {
                const timeVal = (typeof ts.toNumber === 'function') ? ts.toNumber() : ts;
                dateMs = typeof timeVal === 'number' ? timeVal : null;
                const d = new Date(timeVal);
                const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
                const dd = String(d.getDate()).padStart(2, '0');
                const mon = months[d.getMonth()];
                const yy = String(d.getFullYear()).slice(-2);
                const hh = String(d.getHours()).padStart(2, '0');
                const mm = String(d.getMinutes()).padStart(2, '0');
                const ss = String(d.getSeconds()).padStart(2, '0');
                dateStr = `${dd}-${mon}-${yy} ${hh}:${mm}:${ss}`;
            }
            else
                dateStr = '(No Timestamp)';
        } catch (e) {
            log.warn(`Failed to extract timestamp on queue=${queueName}`, e);
        }

        const id = msg.getGuaranteedMessageId() ? msg.getGuaranteedMessageId().toString() : 'N/A';
        const m: StoredMessage = {
            id,
            date: dateStr,
            dateMs,
            size: msg.smfHeader ? msg.smfHeader.messageLength : 0,
            type: typeStr,
            // Standard Properties
            msgProperties: (function () {
                const props: Record<string, unknown> = {};
                for (const [key, getter] of STANDARD_PROPERTY_GETTERS) {
                    try {
                        const val = getter(msg);
                        if (val != null) props[key] = val;
                    } catch {
                        // Standard getter unavailable on this message subtype — skip the field.
                    }
                }
                return props;
            })(),
            // User/Application Properties (formerly headers)
            appProperties: (function () {
                try {
                    const map = msg.getUserPropertyMap();
                    if (!map) return {};
                    const obj: Record<string, unknown> = {};
                    const keys = map.getKeys();
                    keys.forEach((key: string) => {
                        const field = map.getField(key);
                        if (field && typeof field.getValue === 'function') {
                            obj[key] = field.getValue();
                        } else {
                            obj[key] = field;
                        }
                    });
                    return obj;
                } catch (e) {
                    log.warn(`Failed to read the user properties of message ${id} on queue=${queueName}; showing none`, e);
                    return {};
                }
            })(),
            _originalMsg: msg // Store original for details
        };

        // Payload flavor only: decode the body onto the stored message. The no-payload
        // flavor never decodes it, so neither its text nor its bytes ever reach app
        // state. Forward/Delete operate on _originalMsg, not on these fields.
        if (showPayload()) {
            Object.assign(m, extractPayload(msg, m.msgProperties['HTTP Type'] as string | undefined));
        }

        // Store in State — atomic ingest enforces the moving-window cap and keeps
        // displayedMessages + DOM in sync with the store in one synchronous pass.
        // A message it already holds (re-delivered after a re-bind) adds no row.
        if (!ingestMessage(queueName, m)) return;

        // Check if this queue is currently active in UI
        if (state.currentQueue === queueName) {
            state.allMessages = getMessages(queueName);

            // Filter Check for Incoming Message
            if (shouldShowMessage(m)) {
                // If we are in a filtered view, manually add to displayed list
                if (state.displayedMessages !== state.allMessages) {
                    state.displayedMessages.push(m);
                }
                ui.addMessageRow(m);
            }
        }
    }

    return { wire, onBrowserUp, onConnectFailed, onBrowserDown, onGmDisabled, onMessage };
}
