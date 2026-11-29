import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createFloatingList } from '../../src/core/floating-list';

/** An anchor drawn at `rect` and a list `listHeight` tall, in a window `innerHeight` tall (jsdom has no layout). */
let anchor: HTMLElement;
let list: HTMLElement;

function layout(rect: { left: number; top: number; width: number; height: number }, listHeight = 400, innerHeight = 600): void {
    window.innerHeight = innerHeight;
    anchor.getBoundingClientRect = () => ({
        left: rect.left, top: rect.top, width: rect.width, height: rect.height,
        right: rect.left + rect.width, bottom: rect.top + rect.height, x: rect.left, y: rect.top, toJSON: () => ({}),
    });
    Object.defineProperty(list, 'scrollHeight', { value: listHeight, configurable: true });
}

beforeEach(() => {
    anchor = document.createElement('div');
    list = document.createElement('div');
    document.body.append(anchor, list);
});

afterEach(() => {
    anchor.remove();
    list.remove();
    vi.restoreAllMocks();
});

describe('core/floating-list', () => {
    it('marks the list as a floating list, closed until opened', () => {
        const fl = createFloatingList(anchor, list);
        expect(list.classList.contains('floating-list')).toBe(true);
        expect(fl.isOpen()).toBe(false);
        fl.open();
        expect(fl.isOpen()).toBe(true);
        expect(list.classList.contains('show')).toBe(true);
    });

    it('places the list under its anchor, as wide as it, when there is room below', () => {
        layout({ left: 30, top: 100, width: 300, height: 40 });
        createFloatingList(anchor, list).open();
        expect(list.style.left).toBe('30px');
        expect(list.style.width).toBe('300px');
        expect(list.style.top).toBe('144px');
        expect(list.style.bottom).toBe('auto');
        // 600 - 140 - 4 - 8 = 448 free below, so the 220px cap rules.
        expect(list.style.maxHeight).toBe('220px');
    });

    it('opens upwards when there is no room below and more above', () => {
        layout({ left: 30, top: 500, width: 300, height: 40 }, 400, 600);
        createFloatingList(anchor, list).open();
        expect(list.style.top).toBe('auto');
        expect(list.style.bottom).toBe('104px'); // 600 - 500 + 4
        expect(list.style.maxHeight).toBe('220px'); // above = 488
    });

    it('stays below when it is short enough to fit there, or when above is no better', () => {
        layout({ left: 0, top: 500, width: 100, height: 40 }, 30, 600);
        createFloatingList(anchor, list).open();
        expect(list.style.bottom).toBe('auto');

        layout({ left: 0, top: 20, width: 100, height: 40 }, 400, 100);
        createFloatingList(anchor, list).open();
        // below = 100 - 60 - 12 = 28, above = 8: above is no better, so it stays below.
        expect(list.style.top).toBe('64px');
    });

    it('never gives the list less than 72px', () => {
        layout({ left: 0, top: 20, width: 100, height: 40 }, 400, 100);
        createFloatingList(anchor, list).open();
        expect(list.style.maxHeight).toBe('72px');
    });

    it('takes a tallest height of its own', () => {
        layout({ left: 0, top: 100, width: 100, height: 40 });
        createFloatingList(anchor, list, { maxHeight: 150 }).open();
        expect(list.style.maxHeight).toBe('150px');
    });

    it('places an open list again on a second open, without stacking listeners', () => {
        layout({ left: 30, top: 100, width: 300, height: 40 });
        const add = vi.spyOn(window, 'addEventListener');
        const fl = createFloatingList(anchor, list);
        fl.open();
        layout({ left: 60, top: 100, width: 200, height: 40 });
        fl.open();
        expect(list.style.left).toBe('60px');
        expect(list.style.width).toBe('200px');
        expect(add.mock.calls.filter(([type]) => type === 'scroll')).toHaveLength(1);
        expect(add.mock.calls.filter(([type]) => type === 'resize')).toHaveLength(1);
        fl.close();
    });

    it('closes when something outside the list scrolls', () => {
        layout({ left: 0, top: 100, width: 100, height: 40 });
        const fl = createFloatingList(anchor, list);
        fl.open();
        const body = document.createElement('div');
        document.body.appendChild(body);
        body.dispatchEvent(new Event('scroll'));
        expect(fl.isOpen()).toBe(false);
        body.remove();
    });

    it('closes when the window itself scrolls', () => {
        const fl = createFloatingList(anchor, list);
        fl.open();
        window.dispatchEvent(new Event('scroll'));
        expect(fl.isOpen()).toBe(false);
    });

    it('stays open while the list, or something inside it, scrolls', () => {
        const option = document.createElement('div');
        list.appendChild(option);
        const fl = createFloatingList(anchor, list);
        fl.open();
        list.dispatchEvent(new Event('scroll'));
        option.dispatchEvent(new Event('scroll'));
        expect(fl.isOpen()).toBe(true);
        fl.close();
    });

    it('closes when the window is resized', () => {
        const fl = createFloatingList(anchor, list);
        fl.open();
        window.dispatchEvent(new Event('resize'));
        expect(fl.isOpen()).toBe(false);
        expect(list.classList.contains('show')).toBe(false);
    });

    it('removes both listeners on close, and closing a closed list is harmless', () => {
        const remove = vi.spyOn(window, 'removeEventListener');
        const fl = createFloatingList(anchor, list);
        fl.close();
        expect(remove).not.toHaveBeenCalled();
        fl.open();
        fl.close();
        expect(remove.mock.calls.map(([type]) => type).sort()).toEqual(['resize', 'scroll']);
        fl.close();
        expect(remove).toHaveBeenCalledTimes(2);
        window.dispatchEvent(new Event('resize'));
        expect(fl.isOpen()).toBe(false);
    });
});
