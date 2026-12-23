/**
 * The two session settings both connection forms take, Max Messages per Queue
 * and Client Name Identifier: their rules and the wiring of their inputs, used
 * by the Direct form (`module.ts`) and the Provisioned page's Session Settings
 * (`managed-settings.ts`).
 */
import { INPUT_DEBOUNCE_MS } from '../../core/timing';
import { MAX_MESSAGES_PER_QUEUE } from '../../core/connections/defaults';
import { generateUuid } from '../../core/utils';

// 1..100 characters. The inputs' maxlength attribute caps typed length; this
// catches pasted and disallowed characters.
const CLIENT_NAME_ID_REGEX = /^[A-Za-z0-9!@#$%^&*\-=_+/.,]{1,100}$/;

/** One wired input with its inline error. */
export interface SessionField<T> {
    /** The value to use, or null when the input does not hold one (the error says why). */
    validate(): T | null;
    /** Remove the inline error. */
    clear(): void;
}

/** Why `raw` is not a per-queue message cap, or null when it is one. */
export function maxMessagesProblem(raw: string): string | null {
    const n = Number(raw);
    if (raw === '' || !Number.isInteger(n)) return 'Must be a whole number.';
    if (n < 1) return 'Must be at least 1.';
    if (n > MAX_MESSAGES_PER_QUEUE) return `Must not exceed ${MAX_MESSAGES_PER_QUEUE}.`;
    return null;
}

/** Why `id` is not a client name identifier, or null when it is one. */
export function clientNameIdProblem(id: string): string | null {
    if (!id) return 'Identifier is required.';
    if (id.length > 100) return 'Must not exceed 100 characters.';
    if (!CLIENT_NAME_ID_REGEX.test(id)) return 'Allowed: letters, digits, and !@#$%^&*-=_+/.,';
    return null;
}

function showProblem(input: HTMLInputElement, errorEl: HTMLElement, problem: string | null): void {
    input.classList.toggle('is-invalid', problem !== null);
    errorEl.textContent = problem ?? '';
}

export function createMaxMessagesField(input: HTMLInputElement, errorEl: HTMLElement): SessionField<number> {
    let timer: ReturnType<typeof setTimeout> | undefined;

    function validate(): number | null {
        const raw = input.value.trim();
        const problem = maxMessagesProblem(raw);
        showProblem(input, errorEl, problem);
        return problem === null ? Number(raw) : null;
    }

    // Blur validates at once (dropping a pending run); typing validates
    // INPUT_DEBOUNCE_MS after the last keystroke, so the user can finish
    // before an error appears and a corrected value clears it.
    input.addEventListener('blur', () => {
        clearTimeout(timer);
        validate();
    });
    input.addEventListener('input', () => {
        clearTimeout(timer);
        timer = setTimeout(validate, INPUT_DEBOUNCE_MS);
    });

    return {
        validate,
        clear(): void {
            clearTimeout(timer);
            showProblem(input, errorEl, null);
        },
    };
}

export function createClientNameIdField(
    input: HTMLInputElement,
    errorEl: HTMLElement,
    options: {
        /** A blank box: filled with a fresh identifier on blur and refused, or a valid value of its own (''). */
        blank: 'generate' | 'allow';
    },
): SessionField<string> {
    function validate(): string | null {
        // Surrounding whitespace (typically pasted) is dropped, here and in
        // the value handed back.
        const id = input.value.trim();
        const problem = !id && options.blank === 'allow' ? null : clientNameIdProblem(id);
        showProblem(input, errorEl, problem);
        return problem === null ? id : null;
    }

    const clear = (): void => showProblem(input, errorEl, null);

    // On blur the box shows the value that will be used.
    input.addEventListener('blur', () => {
        const trimmed = input.value.trim();
        input.value = trimmed === '' && options.blank === 'generate' ? generateUuid() : trimmed;
        validate();
    });
    // Typing clears a stale error; the full check runs on blur, so the box
    // does not flash red mid-edit.
    input.addEventListener('input', clear);

    return { validate, clear };
}
