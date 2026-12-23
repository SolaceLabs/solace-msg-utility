import { describe, it, expect, vi } from 'vitest';
import {
    clientNameIdProblem, createClientNameIdField, createMaxMessagesField, maxMessagesProblem,
} from '../../../src/modules/connections/session-fields';
import { INPUT_DEBOUNCE_MS } from '../../../src/core/timing';
import { MAX_MESSAGES_PER_QUEUE } from '../../../src/core/connections/defaults';
import { loadModuleDOM } from '../../helpers/loadModuleDOM';
import { required } from '../../../src/core/dom';

/** The inputs of the Provisioned page's Session Settings, from the real template. */
function boxes() {
    const container = loadModuleDOM('connections', 'managed');
    return {
        cap: required<HTMLInputElement>(container, '#managed-max-messages'),
        capError: required(container, '#managed-max-messages-error'),
        id: required<HTMLInputElement>(container, '#managed-client-name-id'),
        idError: required(container, '#managed-client-name-id-error'),
    };
}

const invalid = (input: HTMLInputElement) => input.classList.contains('is-invalid');

describe('connections/session-fields -- the rules', () => {
    it.each([
        ['', 'Must be a whole number.'],
        ['1.5', 'Must be a whole number.'],
        ['ten', 'Must be a whole number.'],
        ['0', 'Must be at least 1.'],
        [String(MAX_MESSAGES_PER_QUEUE + 1), `Must not exceed ${MAX_MESSAGES_PER_QUEUE}.`],
        ['1', null],
        [String(MAX_MESSAGES_PER_QUEUE), null],
    ])('message cap "%s": %s', (raw, problem) => {
        expect(maxMessagesProblem(raw)).toBe(problem);
    });

    it.each([
        ['', 'Identifier is required.'],
        ['a'.repeat(101), 'Must not exceed 100 characters.'],
        ['has space', 'Allowed: letters, digits, and !@#$%^&*-=_+/.,'],
        ['a'.repeat(100), null],
        ['Ab1!@#$%^&*-=_+/.,', null],
    ])('client name identifier "%s": %s', (id, problem) => {
        expect(clientNameIdProblem(id)).toBe(problem);
    });
});

describe('connections/session-fields -- the message cap box', () => {
    it('validates at once on blur and after a pause in typing, and clear() removes the error', () => {
        vi.useFakeTimers();
        const { cap, capError } = boxes();
        const field = createMaxMessagesField(cap, capError);

        cap.value = '0';
        cap.dispatchEvent(new Event('input'));
        vi.advanceTimersByTime(INPUT_DEBOUNCE_MS - 1);
        expect(invalid(cap)).toBe(false);
        vi.advanceTimersByTime(1);
        expect([invalid(cap), capError.textContent]).toEqual([true, 'Must be at least 1.']);

        cap.value = '7';
        cap.dispatchEvent(new Event('blur'));
        expect([invalid(cap), capError.textContent]).toEqual([false, '']);
        expect(field.validate()).toBe(7);

        cap.value = '0';
        expect(field.validate()).toBeNull();
        cap.dispatchEvent(new Event('input'));
        field.clear();
        vi.advanceTimersByTime(INPUT_DEBOUNCE_MS);
        expect([invalid(cap), capError.textContent]).toEqual([false, '']);
    });
});

describe('connections/session-fields -- the client name identifier box', () => {
    it('that allows a blank keeps it blank on blur and accepts it as \'\'', () => {
        const { id, idError } = boxes();
        const field = createClientNameIdField(id, idError, { blank: 'allow' });
        id.value = '   ';
        id.dispatchEvent(new Event('blur'));
        expect(id.value).toBe('');
        expect(invalid(id)).toBe(false);
        expect(field.validate()).toBe('');
    });

    it('that generates fills a blank on blur, and refuses one that is validated as it is', () => {
        const { id, idError } = boxes();
        const field = createClientNameIdField(id, idError, { blank: 'generate' });
        expect(field.validate()).toBeNull();
        expect([invalid(id), idError.textContent]).toEqual([true, 'Identifier is required.']);
        id.dispatchEvent(new Event('blur'));
        expect(id.value).toMatch(/^[0-9a-f-]{36}$/);
        expect(invalid(id)).toBe(false);
    });

    it('trims what it accepts, marks what it refuses, and typing clears the mark', () => {
        const { id, idError } = boxes();
        const field = createClientNameIdField(id, idError, { blank: 'allow' });
        id.value = '  desk-7  ';
        expect(field.validate()).toBe('desk-7');
        id.value = 'no spaces here';
        id.dispatchEvent(new Event('blur'));
        expect(invalid(id)).toBe(true);
        expect(field.validate()).toBeNull();
        id.dispatchEvent(new Event('input'));
        expect([invalid(id), idError.textContent]).toEqual([false, '']);
    });
});
