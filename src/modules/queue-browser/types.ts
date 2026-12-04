/**
 * The types Queue Browser shares: the SDK's objects, and the record this
 * module keeps for each message it browses.
 */
import type { SdtNode } from './sdt.js';

/*
 * The Solace SDK ships no type declarations, so its objects are untyped. They
 * are named here, once, so the rest of the module says which SDK object it
 * holds and no other file needs an explicit `any`. This is the module's one
 * SDK-boundary file for the no-explicit-any rule (eslint.config.mjs).
 */
export type SdkNamespace = any;
export type SdkSession = any;
export type SdkBrowser = any;
export type SdkMessage = any;
/** An SDT container or field of a map or stream body. */
export type SdkField = any;

/**
 * The body of a message as the payload flavor stores it: `content` is what the
 * details pane shows; a binary attachment also keeps its original `bytes`, and
 * `binary` marks a payload that is not text (see payload.ts). A map or stream
 * keeps its wire bytes in `bytes` and its decoded value in `sdt`.
 */
export interface StoredPayload {
    content: string;
    bytes?: Uint8Array;
    binary: boolean;
    sdt?: SdtNode;
}

/**
 * A message as service-events.ts's `onMessage` stores it. The payload fields
 * are present only in the payload flavor: the no-payload flavor never decodes
 * the body, so none of them reach app state.
 */
export interface StoredMessage extends Partial<StoredPayload> {
    /** The guaranteed message id as text, or `N/A` when the message has none. */
    id: string;
    /** The sender timestamp as `dd-Mon-yy hh:mm:ss`, `(No Timestamp)` or `N/A`. */
    date: string;
    /** The sender timestamp in milliseconds; null when the message has none or the SDK gave no number. */
    dateMs: number | null;
    /** The message length from the SMF header, in bytes; 0 when the SDK gives no header. */
    size: number;
    /** `Text`, `Binary`, `Map`, `Stream`, or `Message` when the SDK does not say. */
    type: string;
    /** The standard properties the SDK reports, by display name; a property the message lacks is left out. */
    msgProperties: Record<string, unknown>;
    /** The user (application) properties; an SDT field that is not a value is kept as the field. */
    appProperties: Record<string, unknown>;
    /** The SDK message: Forward, Delete and the Raw Content view act on it. */
    _originalMsg: SdkMessage;
}

/** A stored message of the payload flavor, which holds the body fields. */
export type PayloadMessage = StoredMessage & StoredPayload;
