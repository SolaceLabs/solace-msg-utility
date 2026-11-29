/**
 * Query a required element from a root node. Throws if the element is missing,
 * giving modules a loud fail-fast signal at install time instead of silent
 * partial wiring. Callers can treat the return value as non-null.
 */
export function required<T extends Element = HTMLElement>(root: ParentNode, selector: string): T {
    const el = root.querySelector<T>(selector);
    if (!el) throw new Error(`Required element missing: ${selector}`);
    return el;
}

/**
 * Wires a `<dialog>` to close itself when the user clicks outside the dialog
 * box (on the backdrop). Clicks on the `::backdrop` bubble up with
 * `target === dialog`, but so do clicks on the dialog's own padding (any area
 * the user sees as "inside the modal" that no child element catches). To tell
 * them apart, hit-test the click coordinates against the dialog's bounding
 * rect: only close when the point is geometrically outside the box.
 */
export function attachBackdropClose(dialog: HTMLDialogElement): void {
    dialog.addEventListener('click', (e) => {
        if (e.target !== dialog) return;
        const rect = dialog.getBoundingClientRect();
        const inside =
            e.clientX >= rect.left &&
            e.clientX <= rect.right &&
            e.clientY >= rect.top &&
            e.clientY <= rect.bottom;
        if (!inside) dialog.close('backdrop');
    });
}

const FOCUSABLE = 'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex="0"]';

/**
 * Opens a popup and puts the focus on its first field or button rather than on
 * its X: the first enabled button, input, select, textarea, link or
 * `tabindex="0"` region in document order that is not the `.modal-close`
 * button and not inside a `.hidden` or `[hidden]` element. A popup with no
 * such control keeps the browser's own choice.
 */
export function openModal(dialog: HTMLDialogElement): void {
    dialog.showModal();
    const first = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE)).find(
        (el) => !el.classList.contains('modal-close') && !el.closest('.hidden, [hidden]'),
    );
    first?.focus();
}

/**
 * Shows `msg` in an error element, or hides the element for null / empty.
 * The one place modules turn an error banner on and off.
 */
export function setError(el: HTMLElement, msg: string | null): void {
    el.textContent = msg ?? '';
    el.classList.toggle('hidden', !msg);
}
