/**
 * A dropdown list drawn above everything and placed in code, for a list inside
 * a popup: a `position: fixed` list is never cut by the popup's scrolling box.
 * The list sits under its anchor, or above it when there is no room below, and
 * is capped in height; it closes when anything scrolls or the window is
 * resized, because the place it was given would then be wrong. The helper adds
 * the class `floating-list` (src/css/components.css) to the list; the list's
 * owner styles its look.
 */

export interface FloatingList {
    /** Show the list against its anchor. On an open list, place it again. */
    open(): void;
    close(): void;
    isOpen(): boolean;
}

export interface FloatingListOptions {
    /** Tallest the list may be, in px. Default 220. */
    maxHeight?: number;
}

/** Space between the anchor and the list, in px. */
const GAP = 4;
/** Space kept clear at the window's edge, in px. */
const EDGE = 8;
/** The least height a list is given, in px. */
const MIN_HEIGHT = 72;

export function createFloatingList(anchor: HTMLElement, list: HTMLElement, options: FloatingListOptions = {}): FloatingList {
    const maxHeight = options.maxHeight ?? 220;
    let listening = false;
    list.classList.add('floating-list');

    function place(): void {
        const rect = anchor.getBoundingClientRect();
        const below = window.innerHeight - rect.bottom - GAP - EDGE;
        const above = rect.top - GAP - EDGE;
        const up = below < Math.min(maxHeight, list.scrollHeight) && above > below;
        list.style.left = `${rect.left}px`;
        list.style.width = `${rect.width}px`;
        list.style.maxHeight = `${Math.max(MIN_HEIGHT, Math.min(maxHeight, up ? above : below))}px`;
        list.style.top = up ? 'auto' : `${rect.bottom + GAP}px`;
        list.style.bottom = up ? `${window.innerHeight - rect.top + GAP}px` : 'auto';
    }

    function onScroll(e: Event): void {
        // The user scrolling the list itself is not a reason to close it.
        if (e.target instanceof Node && list.contains(e.target)) return;
        close();
    }

    function onResize(): void {
        close();
    }

    function open(): void {
        list.classList.add('show');
        place();
        if (listening) return;
        listening = true;
        window.addEventListener('scroll', onScroll, true);
        window.addEventListener('resize', onResize);
    }

    function close(): void {
        list.classList.remove('show');
        if (!listening) return;
        listening = false;
        window.removeEventListener('scroll', onScroll, true);
        window.removeEventListener('resize', onResize);
    }

    return { open, close, isOpen: () => list.classList.contains('show') };
}
