import { describe, it, expect } from 'vitest';
import {
    COLUMNS, DEFAULT_COLUMNS, CHOOSABLE_COLUMNS, DEFAULT_SORT, MAX_RENDERED_ROWS,
    visibleColumns, nextSort, sortRows, numberFilter, filterRows, diffRows, headHtml, colsHtml, tableMinWidthRem, bodyHtml, changeMark, formatCount,
    type RowDeltas,
} from '../../../src/modules/queue-monitor/table';
import { rowKey, type QueueRow } from '../../../src/modules/queue-monitor/parse';
import { makeRow } from './fixtures';
import { readSource } from '../../helpers/sources';

const DEFAULTS = new Set(DEFAULT_COLUMNS);

function headTable(html: string): HTMLTableElement {
    const t = document.createElement('table');
    t.innerHTML = `<thead>${html}</thead>`;
    return t;
}

function bodyTable(html: string): HTMLTableSectionElement {
    const t = document.createElement('table');
    t.innerHTML = `<tbody>${html}</tbody>`;
    return t.tBodies[0];
}

describe('queue-monitor/table', () => {
    describe('columns', () => {
        it('lists the fixed columns first and the choosable ones after', () => {
            expect(COLUMNS.slice(0, 2).map(c => c.id)).toEqual(['vpn', 'queue']);
            expect(CHOOSABLE_COLUMNS.map(c => c.id)).toEqual(COLUMNS.slice(2).map(c => c.id));
            expect(CHOOSABLE_COLUMNS).toHaveLength(6);
        });

        it('shows every optional column by default', () => {
            expect(DEFAULT_COLUMNS).toEqual(['msgs', 'usage', 'highWater', 'binds', 'ingress', 'egress']);
        });

        it('starts sorted by VPN, ascending', () => {
            expect(DEFAULT_SORT).toEqual({ col: 'vpn', dir: 'asc' });
        });
    });

    describe('visibleColumns', () => {
        it('returns the fixed columns plus the chosen ones in column order', () => {
            expect(visibleColumns(new Set(['binds', 'msgs'])).map(c => c.id)).toEqual(['vpn', 'queue', 'msgs', 'binds']);
        });

        it('returns only the fixed columns when none is chosen, and ignores unknown ids', () => {
            expect(visibleColumns(new Set()).map(c => c.id)).toEqual(['vpn', 'queue']);
            expect(visibleColumns(new Set(['nope'])).map(c => c.id)).toEqual(['vpn', 'queue']);
        });
    });

    describe('nextSort', () => {
        it('flips the direction of the sorted column', () => {
            expect(nextSort({ col: 'msgs', dir: 'desc' }, 'msgs')).toEqual({ col: 'msgs', dir: 'asc' });
            expect(nextSort({ col: 'msgs', dir: 'asc' }, 'msgs')).toEqual({ col: 'msgs', dir: 'desc' });
        });

        it('starts a text column ascending', () => {
            expect(nextSort({ col: 'msgs', dir: 'desc' }, 'queue')).toEqual({ col: 'queue', dir: 'asc' });
        });

        it.each(['msgs', 'usage', 'ingress'] as const)('starts the %s column descending', col => {
            expect(nextSort(DEFAULT_SORT, col)).toEqual({ col, dir: 'desc' });
        });
    });

    describe('sortRows', () => {
        const a = makeRow({ vpn: 'vpn-1', queue: 'a', msgs: 5, ingress: true });
        const b = makeRow({ vpn: 'vpn-1', queue: 'b', msgs: 50, ingress: false });
        const c = makeRow({ vpn: 'vpn-2', queue: 'a', msgs: 20, ingress: true });
        const names = (rows: QueueRow[]): string[] => rows.map(r => `${r.vpn}/${r.queue}`);

        it('sorts text by locale, in both directions', () => {
            expect(names(sortRows([c, b, a], { col: 'vpn', dir: 'asc' }))).toEqual(['vpn-1/a', 'vpn-1/b', 'vpn-2/a']);
            expect(names(sortRows([a, b, c], { col: 'vpn', dir: 'desc' }))).toEqual(['vpn-2/a', 'vpn-1/a', 'vpn-1/b']);
        });

        it('sorts a queue name column by name', () => {
            expect(names(sortRows([c, b, a], { col: 'queue', dir: 'desc' }))).toEqual(['vpn-1/b', 'vpn-1/a', 'vpn-2/a']);
        });

        it('sorts numbers numerically, not as text', () => {
            expect(names(sortRows([a, b, c], { col: 'msgs', dir: 'asc' }))).toEqual(['vpn-1/a', 'vpn-2/a', 'vpn-1/b']);
            expect(names(sortRows([a, b, c], { col: 'msgs', dir: 'desc' }))).toEqual(['vpn-1/b', 'vpn-2/a', 'vpn-1/a']);
        });

        it('sorts flags with false before true when ascending', () => {
            expect(names(sortRows([a, b, c], { col: 'ingress', dir: 'asc' }))).toEqual(['vpn-1/b', 'vpn-1/a', 'vpn-2/a']);
            expect(names(sortRows([a, b, c], { col: 'ingress', dir: 'desc' }))).toEqual(['vpn-1/a', 'vpn-2/a', 'vpn-1/b']);
        });

        it('puts a null value after every other value in both directions', () => {
            const none = makeRow({ vpn: 'vpn-1', queue: 'none', msgs: null });
            expect(names(sortRows([none, a, b], { col: 'msgs', dir: 'asc' }))).toEqual(['vpn-1/a', 'vpn-1/b', 'vpn-1/none']);
            expect(names(sortRows([none, a, b], { col: 'msgs', dir: 'desc' }))).toEqual(['vpn-1/b', 'vpn-1/a', 'vpn-1/none']);
            expect(names(sortRows([a, none, b], { col: 'msgs', dir: 'desc' }))).toEqual(['vpn-1/b', 'vpn-1/a', 'vpn-1/none']);
        });

        it('breaks ties by VPN then queue, ascending, whatever the direction', () => {
            const tied = ['vpn-2/a', 'vpn-1/b', 'vpn-1/a'].map(n => {
                const [vpn, queue] = n.split('/');
                return makeRow({ vpn, queue, msgs: 10 });
            });
            const expected = ['vpn-1/a', 'vpn-1/b', 'vpn-2/a'];
            expect(names(sortRows(tied, { col: 'msgs', dir: 'asc' }))).toEqual(expected);
            expect(names(sortRows(tied, { col: 'msgs', dir: 'desc' }))).toEqual(expected);
        });

        it('breaks ties between rows that are both null the same way', () => {
            const n1 = makeRow({ vpn: 'vpn-2', queue: 'a', binds: null });
            const n2 = makeRow({ vpn: 'vpn-1', queue: 'a', binds: null });
            expect(names(sortRows([n1, n2], { col: 'binds', dir: 'desc' }))).toEqual(['vpn-1/a', 'vpn-2/a']);
        });

        it('returns a copy and leaves the input order alone', () => {
            const input = [c, a, b];
            const sorted = sortRows(input, DEFAULT_SORT);
            expect(sorted).not.toBe(input);
            expect(names(input)).toEqual(['vpn-2/a', 'vpn-1/a', 'vpn-1/b']);
        });
    });

    describe('numberFilter', () => {
        it.each([
            ['>1000', 'num', 1001, true],
            ['>1000', 'num', 1000, false],
            ['>=1000', 'num', 1000, true],
            ['<5', 'num', 4, true],
            ['<5', 'num', 5, false],
            ['<=5', 'num', 5, true],
            ['<=5', 'num', 6, false],
            ['=7', 'num', 7, true],
            ['7', 'num', 7, true],
            ['7', 'num', 8, false],
            ['  > 10 ', 'num', 11, true],
            ['>0.5', 'num', 0.6, true],
            ['1.5', 'num', 1.5, true],
            ['>10MB', 'bytes', 10 * 1048576 + 1, true],
            ['>10MB', 'bytes', 10 * 1048576, false],
            ['>=1kb', 'bytes', 1024, true],
            ['<2 gb', 'bytes', 1024 ** 3, true],
            ['<2 gb', 'bytes', 2 * 1024 ** 3, false],
            ['100B', 'bytes', 100, true],
            ['>100', 'bytes', 101, true],
            ['>=1.5MB', 'bytes', 1572864, true],
        ] as const)('%j on a %s column tests %d as %s', (text, kind, value, expected) => {
            const parsed = numberFilter(text, kind);
            expect(parsed.ok && parsed.test ? parsed.test(value) : 'not ok').toBe(expected);
        });

        it.each(['', '   '])('treats blank text %j as no filter', text => {
            expect(numberFilter(text, 'num')).toEqual({ ok: true, test: null });
        });

        it.each([
            ['10MB', 'num'],
            ['10MB', 'flag'],
            ['abc', 'num'],
            ['>>5', 'num'],
            ['-5', 'num'],
            ['!=5', 'num'],
            ['5 5', 'num'],
            ['10TB', 'bytes'],
            ['>', 'num'],
        ] as const)('rejects %j on a %s column', (text, kind) => {
            expect(numberFilter(text, kind)).toEqual({ ok: false });
        });
    });

    describe('filterRows', () => {
        const small = makeRow({ queue: 'small', msgs: 10, usage: 1024, ingress: true });
        const big = makeRow({ queue: 'big', msgs: 5000, usage: 5 * 1048576, ingress: false });
        const unknown = makeRow({ queue: 'unknown', msgs: null, usage: null, ingress: null });
        const rows = [small, big, unknown];
        const names = (r: QueueRow[]): string[] => r.map(x => x.queue);

        it('keeps every row when nothing is typed', () => {
            expect(filterRows(rows, {})).toEqual(rows);
            expect(filterRows(rows, { msgs: '', ingress: '' })).toEqual(rows);
        });

        it('filters a number column and drops rows with no value', () => {
            expect(names(filterRows(rows, { msgs: '>100' }))).toEqual(['big']);
            expect(names(filterRows(rows, { msgs: '<=10' }))).toEqual(['small']);
        });

        it('filters a bytes column with units', () => {
            expect(names(filterRows(rows, { usage: '>1MB' }))).toEqual(['big']);
            expect(names(filterRows(rows, { usage: '<=1KB' }))).toEqual(['small']);
        });

        it('combines filters from several columns', () => {
            expect(names(filterRows(rows, { msgs: '>1', usage: '<1MB' }))).toEqual(['small']);
            expect(filterRows(rows, { msgs: '>1', usage: '<1KB' })).toEqual([]);
        });

        it('filters a flag column on or off, and drops rows with no value', () => {
            expect(names(filterRows(rows, { ingress: 'on' }))).toEqual(['small']);
            expect(names(filterRows(rows, { ingress: 'off' }))).toEqual(['big']);
            expect(names(filterRows(rows, { ingress: '' }))).toEqual(['small', 'big', 'unknown']);
        });

        it('filters nothing for text a number column cannot read or a flag column does not offer', () => {
            expect(filterRows(rows, { msgs: '>>1' })).toEqual(rows);
            expect(filterRows(rows, { usage: '10 parsecs', ingress: 'maybe' })).toEqual(rows);
        });

        it('ignores unknown ids and text columns', () => {
            expect(filterRows(rows, { nope: '>1', queue: 'small', vpn: 'x' })).toEqual(rows);
        });
    });

    describe('diffRows', () => {
        const before = makeRow({ msgs: 100, usage: 2000, binds: 2 });
        const previous = new Map([[rowKey(before), before]]);

        it('records the rise or fall of each changed number, now minus before', () => {
            const now = makeRow({ msgs: 130, usage: 1500, binds: 2 });
            const deltas = diffRows(previous, [now]);
            expect(deltas.get(rowKey(now))).toEqual({ msgs: 30, usage: -500 });
        });

        it('gives no entry to a row where nothing changed', () => {
            expect(diffRows(previous, [{ ...before }]).size).toBe(0);
        });

        it('gives no entry to a row that was not in the previous poll', () => {
            expect(diffRows(previous, [makeRow({ queue: 'billing.events', msgs: 999 })]).size).toBe(0);
        });

        it('skips a number that is null in either poll, and the flags', () => {
            const now = makeRow({ msgs: null, usage: 2000, binds: 2, ingress: false });
            expect(diffRows(previous, [now]).size).toBe(0);
            const reverse = new Map([[rowKey(now), now]]);
            expect(diffRows(reverse, [makeRow({ msgs: 7, usage: 2000, binds: 2 })]).size).toBe(0);
        });

        it('compares only the rows it is given', () => {
            expect(diffRows(previous, []).size).toBe(0);
        });
    });

    describe('headHtml', () => {
        const columns = visibleColumns(DEFAULTS);

        it('has one group cell per run of columns sharing a group', () => {
            const cells = [...headTable(headHtml(columns, {})).querySelectorAll('tr.qmon-group-row th')];
            expect(cells.map(c => [c.textContent, c.getAttribute('colspan'), c.getAttribute('scope')])).toEqual([
                ['', '2', 'colgroup'],
                ['Spool', '3', 'colgroup'],
                ['Consumers', '3', 'colgroup'],
            ]);
        });

        it('leaves out the group of a column that is not chosen', () => {
            const cols = visibleColumns(new Set(['ingress', 'egress']));
            const cells = [...headTable(headHtml(cols, {})).querySelectorAll('tr.qmon-group-row th')];
            expect(cells.map(c => [c.textContent, c.getAttribute('colspan')])).toEqual([['', '2'], ['Consumers', '2']]);
        });

        it('carries each group\'s dividing line down through the heading and filter of its first column', () => {
            const marked = (cols: typeof columns): [(string | null)[], number[]] => {
                const head = headTable(headHtml(cols, {}));
                const headings = [...head.querySelectorAll('th.qmon-heading.qmon-group-start')].map(th => th.getAttribute('data-col'));
                const filters = [...head.querySelector('tr.qmon-filter-row')!.children]
                    .flatMap((th, i) => (th.classList.contains('qmon-group-start') ? [i] : []));
                return [headings, filters];
            };
            expect(marked(columns)).toEqual([['msgs', 'binds'], [2, 5]]);
            expect(marked(visibleColumns(new Set(['ingress', 'egress'])))).toEqual([['ingress'], [2]]);
        });

        it('has a sortable heading for every column, marking the number columns', () => {
            const table = headTable(headHtml(columns, {}));
            const headings = [...table.querySelectorAll('th.qmon-heading')];
            expect(headings).toHaveLength(columns.length);
            expect(headings.map(h => h.getAttribute('data-col'))).toEqual(columns.map(c => c.id));
            expect(headings.every(h => h.getAttribute('scope') === 'col')).toBe(true);
            const numeric = headings.filter(h => h.classList.contains('qmon-num')).map(h => h.getAttribute('data-col'));
            expect(numeric).toEqual(['msgs', 'usage', 'highWater', 'binds']);
            const button = table.querySelector('button.qmon-sort[data-sort="usage"]')!;
            expect(button.getAttribute('type')).toBe('button');
            expect(button.textContent).toBe('Spool usage');
            expect(button.querySelector('svg')).not.toBeNull();
        });

        it('has a filter cell per column: nothing for text, an input for numbers, a select for flags', () => {
            const row = headTable(headHtml(columns, {})).querySelector('tr.qmon-filter-row')!;
            expect(row.children).toHaveLength(columns.length);
            expect(row.children[0].children).toHaveLength(0);
            expect(row.children[1].children).toHaveLength(0);

            const msgs = row.querySelector<HTMLInputElement>('input[data-filter="msgs"]')!;
            expect(msgs.placeholder).toBe('>1000');
            expect(msgs.getAttribute('aria-label')).toBe('Filter Messages');
            expect(msgs.getAttribute('autocomplete')).toBe('off');
            expect(msgs.classList.contains('form-control')).toBe(true);
            expect(row.querySelector<HTMLInputElement>('input[data-filter="usage"]')!.placeholder).toBe('>10MB');

            const ingress = row.querySelector<HTMLSelectElement>('select[data-filter="ingress"]')!;
            expect([...ingress.options].map(o => [o.value, o.textContent])).toEqual([['', 'Any'], ['on', 'On'], ['off', 'Off']]);
            expect(ingress.getAttribute('aria-label')).toBe('Filter Incoming');
            expect(row.querySelectorAll('input')).toHaveLength(4);
            expect(row.querySelectorAll('select')).toHaveLength(2);
        });

        it('shows the typed filters, selecting the current flag option', () => {
            const row = headTable(headHtml(columns, { msgs: '>50', egress: 'off' })).querySelector('tr.qmon-filter-row')!;
            expect(row.querySelector<HTMLInputElement>('input[data-filter="msgs"]')!.value).toBe('>50');
            const egress = row.querySelector<HTMLSelectElement>('select[data-filter="egress"]')!;
            expect(egress.value).toBe('off');
            expect([...egress.options].filter(o => o.selected).map(o => o.value)).toEqual(['off']);
            expect(row.querySelector<HTMLSelectElement>('select[data-filter="ingress"]')!.value).toBe('');
        });

        it('escapes a typed filter value', () => {
            const row = headTable(headHtml(columns, { msgs: '"><b>' })).querySelector('tr.qmon-filter-row')!;
            expect(row.querySelector('b')).toBeNull();
            expect(row.querySelector<HTMLInputElement>('input[data-filter="msgs"]')!.value).toBe('"><b>');
        });
    });

    describe('colsHtml', () => {
        const classes = (html: string): (string | null)[] => {
            const t = document.createElement('table');
            t.innerHTML = `<colgroup>${html}</colgroup>`;
            return [...t.querySelectorAll('col')].map(c => c.getAttribute('class'));
        };

        it('gives each shown column one col, in column order, with the class of its kind', () => {
            expect(classes(colsHtml(visibleColumns(DEFAULTS)))).toEqual([
                'qmon-col-vpn', 'qmon-col-queue', 'qmon-col-num', 'qmon-col-num', 'qmon-col-num', 'qmon-col-num', 'qmon-col-flag', 'qmon-col-flag',
            ]);
        });

        it('gives a reduced set only the cols of its columns', () => {
            expect(classes(colsHtml(visibleColumns(new Set(['usage', 'egress']))))).toEqual([
                'qmon-col-vpn', 'qmon-col-queue', 'qmon-col-num', 'qmon-col-flag',
            ]);
        });
    });

    describe('tableMinWidthRem', () => {
        it('adds up the widths of every column shown', () => {
            expect(tableMinWidthRem(visibleColumns(DEFAULTS))).toBe(55.5);
        });

        it('is the two fixed columns alone when no other is chosen', () => {
            expect(tableMinWidthRem(visibleColumns(new Set()))).toBe(13.5);
        });

        it('adds up a reduced set by kind', () => {
            // VPN 7.5 + Queue 6 + Messages 7.25 + Incoming 6.5
            expect(tableMinWidthRem(visibleColumns(new Set(['msgs', 'ingress'])))).toBe(27.25);
        });

        it('is worked out from the widths the stylesheet gives the columns', () => {
            const css = readSource('src/modules/queue-monitor/styles.css');
            const widthOf = (key: string): number => {
                const m = css.match(new RegExp(`\\.qmon-col-${key}\\s*\\{\\s*width:\\s*([\\d.]+)rem;`));
                return Number(m?.[1]);
            };
            const column = (id: string) => COLUMNS.filter(c => c.id === id);
            expect(widthOf('vpn')).toBe(tableMinWidthRem(column('vpn')));
            expect(widthOf('num')).toBe(tableMinWidthRem(column('msgs')));
            expect(widthOf('flag')).toBe(tableMinWidthRem(column('ingress')));
            expect(css).not.toMatch(/\.qmon-col-queue\s*\{/);
        });
    });

    describe('bodyHtml', () => {
        const columns = visibleColumns(DEFAULTS);

        it('writes one row with a cell per column, formatted by kind', () => {
            const tbody = bodyTable(bodyHtml([makeRow()], columns, new Map(), 'none'));
            const tds = tbody.querySelectorAll('tr > td');
            expect(tds).toHaveLength(columns.length);
            expect([...tds].slice(0, 5).map(td => td.textContent)).toEqual(['vpn-1', 'orders.new', '1,200', '1.95 MB', '5 MB']);
            expect(tds[2].classList.contains('qmon-num')).toBe(true);
            expect(tds[5].textContent).toBe('3');
            expect(tds[6].textContent).toBe('On');
            expect(tds[6].querySelector('span')).toBeNull();
            expect(tds[7].querySelector('span.qmon-flag-off')!.textContent).toBe('Off');
        });

        it('shows a dash for a value the broker did not report', () => {
            const row = makeRow({ msgs: null, usage: null, ingress: null });
            const tds = bodyTable(bodyHtml([row], columns, new Map(), 'none')).querySelectorAll('td');
            expect(tds[2].textContent).toBe('-');
            expect(tds[3].textContent).toBe('-');
            expect(tds[6].textContent).toBe('-');
            expect(tds[2].querySelector('.qmon-mark')!.innerHTML).toBe('');
        });

        it('marks a number that rose or fell, with a tint class, an arrow and a title', () => {
            const row = makeRow();
            const deltas: RowDeltas = new Map([[rowKey(row), { msgs: 50, usage: -1048576 }]]);
            const tds = bodyTable(bodyHtml([row], columns, deltas, 'none')).querySelectorAll('td');

            expect(tds[2].classList.contains('qmon-rose')).toBe(true);
            expect(tds[2].getAttribute('title')).toBe('Rose by 50 since the last poll');
            expect(tds[2].querySelector('.qmon-mark svg')).not.toBeNull();
            expect(tds[2].querySelector('.qmon-mark')!.previousElementSibling!.textContent).toBe('1,200');

            expect(tds[3].classList.contains('qmon-fell')).toBe(true);
            expect(tds[3].getAttribute('title')).toBe('Fell by 1 MB since the last poll');
            expect(tds[3].querySelector('.qmon-mark svg')).not.toBeNull();
        });

        it('leaves unchanged numbers and other rows unmarked', () => {
            const row = makeRow();
            const other = makeRow({ queue: 'billing.events' });
            const deltas: RowDeltas = new Map([[rowKey(row), { msgs: 50 }]]);
            const trs = bodyTable(bodyHtml([row, other], columns, deltas, 'none')).querySelectorAll('tr');
            expect(trs[0].querySelectorAll('td')[3].className).toBe('qmon-num');
            expect(trs[0].querySelectorAll('td')[3].hasAttribute('title')).toBe(false);
            expect(trs[0].querySelectorAll('td')[3].querySelector('.qmon-mark')!.innerHTML).toBe('');
            expect(trs[1].querySelectorAll('.qmon-rose, .qmon-fell')).toHaveLength(0);
        });

        it('escapes a hostile queue name and VPN', () => {
            const row = makeRow({ vpn: '<script>x</script>', queue: '<img src=x onerror=alert(1)>' });
            const tbody = bodyTable(bodyHtml([row], columns, new Map(), 'none'));
            expect(tbody.querySelector('img, script')).toBeNull();
            const tds = tbody.querySelectorAll('td');
            expect(tds[0].textContent).toBe('<script>x</script>');
            expect(tds[1].textContent).toBe('<img src=x onerror=alert(1)>');
        });

        it('writes the queue name as a button that carries its VPN and queue', () => {
            const tds = bodyTable(bodyHtml([makeRow()], columns, new Map(), 'none')).querySelectorAll('td');
            const button = tds[1].querySelector<HTMLButtonElement>('button.qmon-link')!;
            expect(button.type).toBe('button');
            expect(button.textContent).toBe('orders.new');
            expect(button.dataset.vpn).toBe('vpn-1');
            expect(button.dataset.queue).toBe('orders.new');
            expect(tds[0].querySelector('button')).toBeNull();
        });

        it('keeps a name that closes an attribute inside its data attributes', () => {
            const row = makeRow({ vpn: 'v"><b>', queue: 'q" onclick="x' });
            const tbody = bodyTable(bodyHtml([row], columns, new Map(), 'none'));
            const button = tbody.querySelector<HTMLButtonElement>('button.qmon-link')!;
            expect(tbody.querySelector('b')).toBeNull();
            expect(button.hasAttribute('onclick')).toBe(false);
            expect(button.dataset.vpn).toBe('v"><b>');
            expect(button.dataset.queue).toBe('q" onclick="x');
        });

        it('writes the empty row, spanning every column, when there are no rows', () => {
            const tbody = bodyTable(bodyHtml([], columns, new Map(), 'No queues <match> yet.'));
            const td = tbody.querySelector('tr.qmon-empty > td')!;
            expect(td.getAttribute('colspan')).toBe(String(columns.length));
            expect(td.textContent).toBe('No queues <match> yet.');
            expect(tbody.querySelector('match')).toBeNull();
            expect(tbody.querySelectorAll('tr')).toHaveLength(1);
        });

        it('writes at most 500 rows and a note with the total', () => {
            const rows = Array.from({ length: 1200 }, (_, i) => makeRow({ queue: `q${i}` }));
            const tbody = bodyTable(bodyHtml(rows, columns, new Map(), 'none'));
            expect(MAX_RENDERED_ROWS).toBe(500);
            expect(tbody.querySelectorAll('tr:not(.qmon-more)')).toHaveLength(500);
            const note = tbody.querySelector('tr.qmon-more > td')!;
            expect(note.getAttribute('colspan')).toBe(String(columns.length));
            expect(note.textContent).toBe('Showing the first 500 of 1,200 queues. Narrow the filters to see the rest.');
            expect(tbody.querySelector('tr.qmon-more')!.nextElementSibling).toBeNull();
        });

        it('writes no note when the rows fit exactly', () => {
            const rows = Array.from({ length: 500 }, (_, i) => makeRow({ queue: `q${i}` }));
            const tbody = bodyTable(bodyHtml(rows, columns, new Map(), 'none'));
            expect(tbody.querySelectorAll('tr')).toHaveLength(500);
            expect(tbody.querySelector('tr.qmon-more')).toBeNull();
        });
    });

    describe('changeMark', () => {
        const bytes = (n: number): string => `${n} B`;

        it('is empty for a number that did not move', () => {
            expect(changeMark(undefined, bytes)).toEqual({ cls: '', title: '', arrow: '' });
            expect(changeMark(0, bytes)).toEqual({ cls: '', title: '', arrow: '' });
        });

        it('marks a rise with the amber class, an up arrow and the size of the move', () => {
            const mark = changeMark(5, bytes);
            expect(mark.cls).toBe(' qmon-rose');
            expect(mark.title).toBe(' title="Rose by 5 B since the last poll"');
            expect(mark.arrow).toContain('M5 1 L9 9 H1 Z');
        });

        it('marks a fall with the teal class, a down arrow and the size of the move', () => {
            const mark = changeMark(-5, bytes);
            expect(mark.cls).toBe(' qmon-fell');
            expect(mark.title).toBe(' title="Fell by 5 B since the last poll"');
            expect(mark.arrow).toContain('M1 1 H9 L5 9 Z');
        });

        it('escapes what the formatter returns', () => {
            expect(changeMark(1, () => '"><b>').title).not.toContain('<b>');
        });
    });

    describe('formatCount', () => {
        it('writes thousands separators', () => {
            expect(formatCount(1234567)).toBe('1,234,567');
        });
    });
});
