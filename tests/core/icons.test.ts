import { describe, it, expect, vi } from 'vitest';
import { ICONS, iconButton } from '../../src/core/icons';

describe('core/icons -- iconButton', () => {
    it('builds a non-submitting icon button named by its label, wired to onClick', () => {
        const onClick = vi.fn();
        const btn = iconButton(ICONS.delete, 'Delete user "bob"', 'btn-icon-danger x-delete', onClick);
        expect(btn.type).toBe('button'); // never submits an enclosing form
        expect(btn.className).toBe('btn-icon btn-icon-danger x-delete');
        expect(btn.title).toBe('Delete user "bob"');
        expect(btn.getAttribute('aria-label')).toBe('Delete user "bob"');
        expect(btn.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
        expect(btn.textContent).toBe('');
        btn.click();
        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('draws the popup X at 24px, named Close, with the svg hidden from assistive technology', () => {
        const btn = iconButton(ICONS.close, 'Close', 'modal-close', () => {});
        expect(btn.className).toBe('btn-icon modal-close');
        expect(btn.title).toBe('Close');
        expect(btn.getAttribute('aria-label')).toBe('Close');
        const svg = btn.querySelector('svg')!;
        expect([svg.getAttribute('width'), svg.getAttribute('height')]).toEqual(['24', '24']);
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        expect(svg.querySelectorAll('line')).toHaveLength(2);
    });
});
