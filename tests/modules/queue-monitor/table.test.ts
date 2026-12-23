import { describe, it, expect } from 'vitest';
import {
    COLUMNS, DEFAULT_COLUMNS, CHOOSABLE_COLUMNS, DEFAULT_SORT, GROUPS, MAX_RENDERED_ROWS, STATUSES, statusRank, quotaPercent,
    visibleColumns, nextSort, sortRows, numberFilter, filterRows, diffRows, headHtml, colsHtml, columnsWidthRem, bodyHtml, changeMark,
    formatCount, formatPercent, limitFormat,
    type ColumnId, type RowDeltas,
} from '../../../src/modules/queue-monitor/table';
import { rowKey, type QueueRow } from '../../../src/modules/queue-monitor/parse';
import { UNREPORTED, makeRow } from './fixtures';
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
        });

        it('shows five optional columns by default', () => {
            expect(DEFAULT_COLUMNS).toEqual(['msgs', 'usage', 'topicCount', 'binds', 'status']);
        });

        it('offers the optional columns by group, each group in one run', () => {
            const byGroup = GROUPS.map(group => [group, CHOOSABLE_COLUMNS.filter(c => c.group === group).map(c => c.id)]);
            expect(byGroup).toEqual([
                ['Spool', ['msgs', 'usage', 'highWater', 'quotaUsed', 'quotaMb', 'maxMsgSize']],
                ['In and out', ['topicCount', 'binds', 'status']],
                ['Consumers', ['unacked', 'access', 'maxBinds', 'maxUnacked']],
                ['Message handling', ['deadMessageQueue', 'respectTtl', 'maxTtl', 'redelivery', 'maxRedelivery', 'deliveryDelay', 'rejectOnDiscard']],
                ['Ownership', ['owner', 'permission', 'durable']],
            ]);
            expect(byGroup.flatMap(([, ids]) => ids)).toEqual(CHOOSABLE_COLUMNS.map(c => c.id));
        });

        it('starts sorted by VPN, ascending', () => {
            expect(DEFAULT_SORT).toEqual({ col: 'vpn', dir: 'asc' });
        });
    });

    describe('statusRank', () => {
        it.each([
            [true, true, 'Enabled'],
            [true, false, 'Incoming only'],
            [false, true, 'Outgoing only'],
            [false, false, 'Disabled'],
        ])('reads incoming %s and outgoing %s as %s', (ingress, egress, label) => {
            expect(STATUSES[statusRank(makeRow({ ingress, egress })) as number].label).toBe(label);
        });

        it.each([[null, true], [false, null], [null, null]])('is null when a direction is not reported (%s, %s)', (ingress, egress) => {
            expect(statusRank(makeRow({ ingress, egress }))).toBeNull();
        });
    });

    describe('quotaPercent', () => {
        const MB = 1048576;

        it.each([
            [2500 * MB, 5000, 50],
            [2265 * MB, 5000, 45.3],
            [1 * MB, 5000, 0],
            [0, 5000, 0],
            [6000 * MB, 5000, 100],
        ])('gives %d bytes of a %d MB quota as %d, with one decimal and at most 100', (usage, quotaMb, expected) => {
            expect(quotaPercent({ usage, quotaMb })).toBe(expected);
        });

        it.each([[null, 5000], [MB, null], [MB, 0]])('is null for a usage of %s and a quota of %s', (usage, quotaMb) => {
            expect(quotaPercent({ usage, quotaMb })).toBeNull();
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

        it.each(['msgs', 'usage', 'topicCount', 'quotaUsed', 'maxTtl'] as const)('starts the %s column descending', col => {
            expect(nextSort(DEFAULT_SORT, col)).toEqual({ col, dir: 'desc' });
        });

        it('starts the status column ascending, so the queues that are not fully enabled come first', () => {
            expect(nextSort(DEFAULT_SORT, 'status')).toEqual({ col: 'status', dir: 'asc' });
        });

        it('starts a yes-or-no column ascending, so No comes first', () => {
            expect(nextSort(DEFAULT_SORT, 'durable')).toEqual({ col: 'durable', dir: 'asc' });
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

        it('sorts the status from disabled to enabled when ascending, with an unknown one last either way', () => {
            const rows = [
                makeRow({ queue: 'enabled', ingress: true, egress: true }),
                makeRow({ queue: 'unknown', ingress: null }),
                makeRow({ queue: 'outgoing', ingress: false, egress: true }),
                makeRow({ queue: 'disabled', ingress: false, egress: false }),
                makeRow({ queue: 'incoming', ingress: true, egress: false }),
            ];
            const queues = (dir: 'asc' | 'desc'): string[] => sortRows(rows, { col: 'status', dir }).map(r => r.queue);
            expect(queues('asc')).toEqual(['disabled', 'incoming', 'outgoing', 'enabled', 'unknown']);
            expect(queues('desc')).toEqual(['enabled', 'outgoing', 'incoming', 'disabled', 'unknown']);
        });

        it.each([
            ['durable', { durable: false }, { durable: true }, { durable: null }],
            ['quotaUsed', { usage: 10 ** 8 }, { usage: 10 ** 9 }, { usage: null }],
            ['quotaMb', { quotaMb: 900 }, { quotaMb: 5000 }, { quotaMb: null }],
            ['owner', { owner: 'app-a' }, { owner: 'app-b' }, { owner: null }],
        ] as [ColumnId, Partial<QueueRow>, Partial<QueueRow>, Partial<QueueRow>][])('sorts the %s column by its value, with an unknown one last either way', (col, low, high, unknown) => {
            const rows = [
                makeRow({ queue: 'unknown', ...unknown }), makeRow({ queue: 'high', ...high }), makeRow({ queue: 'low', ...low }),
            ];
            const queues = (dir: 'asc' | 'desc'): string[] => sortRows(rows, { col, dir }).map(r => r.queue);
            expect(queues('asc')).toEqual(['low', 'high', 'unknown']);
            expect(queues('desc')).toEqual(['high', 'low', 'unknown']);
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
            ['>80%', 'percent', 80.1, true],
            ['>80 %', 'percent', 80, false],
            ['45.3', 'percent', 45.3, true],
        ] as const)('%j on a %s column tests %d as %s', (text, kind, value, expected) => {
            const parsed = numberFilter(text, kind);
            expect(parsed.ok && parsed.test ? parsed.test(value) : 'not ok').toBe(expected);
        });

        it.each(['', '   '])('treats blank text %j as no filter', text => {
            expect(numberFilter(text, 'num')).toEqual({ ok: true, test: null });
        });

        it.each([
            ['10MB', 'num'],
            ['10MB', 'status'],
            ['abc', 'num'],
            ['>>5', 'num'],
            ['-5', 'num'],
            ['!=5', 'num'],
            ['5 5', 'num'],
            ['10TB', 'bytes'],
            ['10%', 'bytes'],
            ['80%', 'num'],
            ['80MB', 'percent'],
            ['80%%', 'percent'],
            ['>', 'num'],
        ] as const)('rejects %j on a %s column', (text, kind) => {
            expect(numberFilter(text, kind)).toEqual({ ok: false });
        });
    });

    describe('filterRows', () => {
        const small = makeRow({ queue: 'small', msgs: 10, usage: 1024, ingress: true, egress: true });
        const big = makeRow({ queue: 'big', msgs: 5000, usage: 5 * 1048576, ingress: false });
        const unknown = makeRow({ queue: 'unknown', msgs: null, usage: null, ingress: null });
        const rows = [small, big, unknown];
        const names = (r: QueueRow[]): string[] => r.map(x => x.queue);

        it('keeps every row when nothing is typed', () => {
            expect(filterRows(rows, {})).toEqual(rows);
            expect(filterRows(rows, { msgs: '', status: '' })).toEqual(rows);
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

        it.each(STATUSES.map(s => [s.id]))('filters the status column to %s, and drops rows with no status', id => {
            const all = [
                makeRow({ queue: 'enabled', ingress: true, egress: true }),
                makeRow({ queue: 'incoming', ingress: true, egress: false }),
                makeRow({ queue: 'outgoing', ingress: false, egress: true }),
                makeRow({ queue: 'disabled', ingress: false, egress: false }),
                unknown,
            ];
            expect(names(filterRows(all, { status: id }))).toEqual([id]);
        });

        it('filters a yes-or-no column, and drops rows that do not report it', () => {
            const all = [makeRow({ queue: 'yes', durable: true }), makeRow({ queue: 'no', durable: false }), makeRow({ queue: 'unknown', durable: null })];
            expect(names(filterRows(all, { durable: 'yes' }))).toEqual(['yes']);
            expect(names(filterRows(all, { durable: 'no' }))).toEqual(['no']);
            expect(names(filterRows(all, { durable: '' }))).toEqual(['yes', 'no', 'unknown']);
        });

        it('filters the quota used by its percentage, and the quota in bytes like every bytes column', () => {
            const all = [
                makeRow({ queue: 'full', usage: 900 * 1048576, quotaMb: 1000 }),
                makeRow({ queue: 'roomy', usage: 900 * 1048576, quotaMb: 5000 }),
                makeRow({ queue: 'no quota', quotaMb: 0 }),
            ];
            expect(names(filterRows(all, { quotaUsed: '>=90%' }))).toEqual(['full']);
            expect(names(filterRows(all, { quotaUsed: '<90' }))).toEqual(['roomy']);
            expect(names(filterRows(all, { quotaMb: '>1GB' }))).toEqual(['roomy']);
            expect(names(filterRows(all, { quotaMb: '=1000MB' }))).toEqual(['full']);
        });

        it('filters nothing for text a number column cannot read or a choice column does not offer', () => {
            expect(filterRows(rows, { msgs: '>>1' })).toEqual(rows);
            expect(filterRows(rows, { usage: '10 parsecs', status: 'maybe', durable: 'maybe' })).toEqual(rows);
        });

        it('ignores unknown ids and text columns', () => {
            expect(filterRows(rows, { nope: '>1', queue: 'small', vpn: 'x', owner: 'nobody' })).toEqual(rows);
        });
    });

    describe('diffRows', () => {
        const before = makeRow({ msgs: 100, usage: 2000, topicCount: 2, binds: 2 });
        const previous = new Map([[rowKey(before), before]]);

        it('records the rise or fall of each changed number, now minus before', () => {
            const now = makeRow({ msgs: 130, usage: 1500, topicCount: 3, binds: 2 });
            const deltas = diffRows(previous, [now]);
            expect(deltas.get(rowKey(now))).toEqual({ msgs: 30, usage: -500, topicCount: 1 });
        });

        it('compares the quota used by the figure shown, and leaves out flags and text', () => {
            const was = makeRow({ usage: 500 * 1048576, quotaMb: 1000 });
            const now = { ...was, usage: 750 * 1048576, unacked: 3, durable: false, owner: 'someone-else' };
            expect(diffRows(new Map([[rowKey(was), was]]), [now]).get(rowKey(now))).toEqual({ usage: 250 * 1048576, quotaUsed: 25, unacked: -5 });

            const hardly = { ...was, usage: was.usage! + 1 };
            expect(diffRows(new Map([[rowKey(was), was]]), [hardly]).get(rowKey(hardly))).toEqual({ usage: 1 });
        });

        it('gives no entry to a row where nothing changed', () => {
            expect(diffRows(previous, [{ ...before }]).size).toBe(0);
        });

        it('gives no entry to a row that was not in the previous poll', () => {
            expect(diffRows(previous, [makeRow({ queue: 'billing.events', msgs: 999 })]).size).toBe(0);
        });

        it('skips a number that is null in either poll, and the status', () => {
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
                ['Spool', '2', 'colgroup'],
                ['In and out', '3', 'colgroup'],
            ]);
        });

        it('names every group once when every column is shown', () => {
            const cells = [...headTable(headHtml(COLUMNS, {})).querySelectorAll('tr.qmon-group-row th')];
            expect(cells.map(c => [c.textContent, c.getAttribute('colspan')])).toEqual([
                ['', '2'], ['Spool', '6'], ['In and out', '3'], ['Consumers', '4'], ['Message handling', '7'], ['Ownership', '3'],
            ]);
        });

        it('leaves out the group of a column that is not chosen', () => {
            const cols = visibleColumns(new Set(['binds', 'status']));
            const cells = [...headTable(headHtml(cols, {})).querySelectorAll('tr.qmon-group-row th')];
            expect(cells.map(c => [c.textContent, c.getAttribute('colspan')])).toEqual([['', '2'], ['In and out', '2']]);
        });

        it('carries each group\'s dividing line down through the heading and filter of its first column', () => {
            const marked = (cols: typeof columns): [(string | null)[], number[]] => {
                const head = headTable(headHtml(cols, {}));
                const headings = [...head.querySelectorAll('th.qmon-heading.qmon-group-start')].map(th => th.getAttribute('data-col'));
                const filters = [...head.querySelector('tr.qmon-filter-row')!.children]
                    .flatMap((th, i) => (th.classList.contains('qmon-group-start') ? [i] : []));
                return [headings, filters];
            };
            expect(marked(columns)).toEqual([['msgs', 'topicCount'], [2, 4]]);
            expect(marked(visibleColumns(new Set(['binds', 'status'])))).toEqual([['binds'], [2]]);
        });

        it('has a sortable heading for every column, marking the number columns', () => {
            const table = headTable(headHtml(columns, {}));
            const headings = [...table.querySelectorAll('th.qmon-heading')];
            expect(headings).toHaveLength(columns.length);
            expect(headings.map(h => h.getAttribute('data-col'))).toEqual(columns.map(c => c.id));
            expect(headings.every(h => h.getAttribute('scope') === 'col')).toBe(true);
            const numeric = headings.filter(h => h.classList.contains('qmon-num')).map(h => h.getAttribute('data-col'));
            expect(numeric).toEqual(['msgs', 'usage', 'topicCount', 'binds']);
            const button = table.querySelector('button.qmon-sort[data-sort="usage"]')!;
            expect(button.getAttribute('type')).toBe('button');
            expect(button.textContent).toBe('Spool usage');
            expect(button.querySelector('svg')).not.toBeNull();
        });

        it('has a filter cell per column: nothing for text, an input for numbers, a select for the status', () => {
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

            const status = row.querySelector<HTMLSelectElement>('select[data-filter="status"]')!;
            expect([...status.options].map(o => [o.value, o.textContent])).toEqual([
                ['', 'Any'], ['enabled', 'Enabled'], ['outgoing', 'Outgoing only'], ['incoming', 'Incoming only'], ['disabled', 'Disabled'],
            ]);
            expect(status.getAttribute('aria-label')).toBe('Filter Status');
            expect(row.querySelectorAll('input')).toHaveLength(4);
            expect(row.querySelectorAll('select')).toHaveLength(1);
        });

        it('offers Yes and No under a flag, suggests a percentage under Quota used, and leaves a text column without a filter', () => {
            const cols = visibleColumns(new Set(['quotaUsed', 'durable', 'owner']));
            const table = headTable(headHtml(cols, { durable: 'no' }));
            const durable = table.querySelector<HTMLSelectElement>('select[data-filter="durable"]')!;
            expect([...durable.options].map(o => [o.value, o.textContent])).toEqual([['', 'Any'], ['yes', 'Yes'], ['no', 'No']]);
            expect(durable.value).toBe('no');
            expect(durable.getAttribute('aria-label')).toBe('Filter Durable');
            expect(table.querySelector<HTMLInputElement>('input[data-filter="quotaUsed"]')!.placeholder).toBe('>80%');
            expect(table.querySelector('[data-filter="owner"]')).toBeNull();
            expect(table.querySelector('th[data-col="quotaUsed"]')!.classList.contains('qmon-num')).toBe(true);
            expect(table.querySelector('th[data-col="durable"]')!.classList.contains('qmon-num')).toBe(false);
        });

        it('shows the typed filters, selecting the current status option', () => {
            const row = headTable(headHtml(columns, { msgs: '>50', status: 'incoming' })).querySelector('tr.qmon-filter-row')!;
            expect(row.querySelector<HTMLInputElement>('input[data-filter="msgs"]')!.value).toBe('>50');
            const status = row.querySelector<HTMLSelectElement>('select[data-filter="status"]')!;
            expect(status.value).toBe('incoming');
            expect([...status.options].filter(o => o.selected).map(o => o.value)).toEqual(['incoming']);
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
                'qmon-col-vpn', 'qmon-col-queue', 'qmon-col-num', 'qmon-col-num', 'qmon-col-wide', 'qmon-col-num', 'qmon-col-status',
            ]);
        });

        it('gives text columns a wider col, a flag that of a number, and a long heading one that holds its longest word', () => {
            const ids = ['unacked', 'maxRedelivery', 'durable', 'owner'];
            expect(classes(colsHtml(visibleColumns(new Set(ids)))).slice(2)).toEqual([
                'qmon-col-wider', 'qmon-col-wide', 'qmon-col-text', 'qmon-col-num',
            ]);
        });

        it('gives a reduced set only the cols of its columns', () => {
            expect(classes(colsHtml(visibleColumns(new Set(['usage', 'status']))))).toEqual([
                'qmon-col-vpn', 'qmon-col-queue', 'qmon-col-num', 'qmon-col-status',
            ]);
        });
    });

    describe('columnsWidthRem', () => {
        it('adds up the widths of every column shown', () => {
            expect(columnsWidthRem(visibleColumns(DEFAULTS))).toBe(55.125);
        });

        it('is the two fixed columns alone when no other is chosen', () => {
            expect(columnsWidthRem(visibleColumns(new Set()))).toBe(16.875);
        });

        it('adds up a reduced set by kind', () => {
            // VPN 7.5 + Queue 9.375 + Messages 7.25 + Status 8
            expect(columnsWidthRem(visibleColumns(new Set(['msgs', 'status'])))).toBe(32.125);
        });

        it('is worked out from the widths the stylesheet gives the columns', () => {
            const css = readSource('src/modules/queue-monitor/styles.css');
            const widthOf = (key: string): number => {
                const m = css.match(new RegExp(`\\.qmon-col-${key}\\s*\\{\\s*width:\\s*([\\d.]+)rem;`));
                return Number(m?.[1]);
            };
            const column = (id: string) => COLUMNS.filter(c => c.id === id);
            expect(widthOf('vpn')).toBe(columnsWidthRem(column('vpn')));
            expect(widthOf('num')).toBe(columnsWidthRem(column('msgs')));
            expect(widthOf('wide')).toBe(columnsWidthRem(column('topicCount')));
            expect(widthOf('wider')).toBe(columnsWidthRem(column('unacked')));
            expect(widthOf('text')).toBe(columnsWidthRem(column('owner')));
            expect(widthOf('status')).toBe(columnsWidthRem(column('status')));
            expect(css).not.toMatch(/\.qmon-col-queue\s*\{/);
        });

        it('gives VPN at least 120px and Queue at least 150px', () => {
            const px = (id: string): number => columnsWidthRem(COLUMNS.filter(c => c.id === id)) * 16;
            expect(px('vpn')).toBe(120);
            expect(px('queue')).toBe(150);
        });

        it('is worked out from the figures the stylesheet squeezes the columns by, which leave VPN and Queue their least widths', () => {
            const css = readSource('src/modules/queue-monitor/styles.css');
            const names = columnsWidthRem(visibleColumns(new Set()));
            expect(css).toContain(`.qmon-table-fit { --qmon-rem: calc((100cqw - ${names}rem) / (var(--qmon-full-rem) - ${names})); }`);
            expect(css).not.toMatch(/\.qmon-table-fit \.qmon-col-(vpn|queue)/);
            for (const [key, id] of [
                ['num', 'msgs'], ['wide', 'topicCount'], ['wider', 'unacked'], ['text', 'owner'], ['status', 'status'],
            ]) {
                const width = columnsWidthRem(COLUMNS.filter(c => c.id === id));
                expect(css).toContain(`.qmon-table-fit .qmon-col-${key} { width: min(${width}rem, calc(${width} * var(--qmon-rem))); }`);
            }
            expect(css).toContain('.qmon-table-frame { container-type: inline-size; }');
        });
    });

    describe('the columns that stay in view', () => {
        const css = readSource('src/modules/queue-monitor/styles.css');

        it('are VPN and Queue, first in every row, under one group cell of their own', () => {
            for (const chosen of [new Set<string>(), DEFAULTS, new Set(COLUMNS.map(c => c.id))]) {
                const cols = visibleColumns(chosen);
                expect(cols.slice(0, 2).map(c => c.id)).toEqual(['vpn', 'queue']);
                expect(headTable(headHtml(cols, {})).querySelector('tr.qmon-group-row th')!.getAttribute('colspan')).toBe('2');
            }
        });

        it('stick at the widths they have: Queue at the width of VPN, and the focus clear of both', () => {
            const vpn = columnsWidthRem(COLUMNS.filter(c => c.id === 'vpn'));
            const both = columnsWidthRem(visibleColumns(new Set()));
            expect(css).toContain(`.qmon-table tr:not(.qmon-group-row) > :nth-child(2) { left: ${vpn}rem; }`);
            expect(css).toContain(`.qmon-table-frame { scroll-padding-left: ${both}rem; }`);
        });
    });

    describe('bodyHtml', () => {
        const columns = visibleColumns(DEFAULTS);

        it('writes one row with a cell per column, formatted by kind', () => {
            const tbody = bodyTable(bodyHtml([makeRow()], columns, new Map(), 'none'));
            const tds = tbody.querySelectorAll('tr > td');
            expect(tds).toHaveLength(columns.length);
            expect([...tds].map(td => td.textContent)).toEqual(['vpn-1', 'orders.new', '1,200', '1.95 MB', '2', '3', 'Incoming only']);
            expect(tds[2].classList.contains('qmon-num')).toBe(true);
            expect(tds[4].classList.contains('qmon-num')).toBe(true);
        });

        it('writes the highest usage in bytes when its column is chosen', () => {
            const tds = bodyTable(bodyHtml([makeRow()], visibleColumns(new Set(['highWater'])), new Map(), 'none')).querySelectorAll('td');
            expect(tds[2].textContent).toBe('5 MB');
        });

        const optional = visibleColumns(new Set(CHOOSABLE_COLUMNS.map(c => c.id).filter(id => !DEFAULTS.has(id))));
        const textsOf = (row: QueueRow): Record<string, string | null> => {
            const tds = bodyTable(bodyHtml([row], optional, new Map(), 'none')).querySelectorAll('td');
            return Object.fromEntries(optional.map((c, i) => [c.id, tds[i].textContent]).slice(2));
        };

        it('writes each column the picker adds with its unit', () => {
            expect(textsOf(makeRow({ usage: 2265 * 1048576 }))).toEqual({
                highWater: '5 MB', quotaUsed: '45.3%', quotaMb: '5,000 MB', maxMsgSize: '9.54 MB',
                unacked: '8', access: 'exclusive', maxBinds: '1,000', maxUnacked: '10,000',
                deadMessageQueue: '#DEAD_MSG_QUEUE', respectTtl: 'No', maxTtl: '3,600 s', redelivery: 'Yes', maxRedelivery: '5',
                deliveryDelay: '30 s', rejectOnDiscard: 'Yes',
                owner: 'app-orders', permission: 'Consume (1100)', durable: 'Yes',
            });
        });

        it('says "no limit" for a zero limit, but not for a zero delay', () => {
            expect(textsOf(makeRow({ maxTtl: 0, maxRedelivery: 0, deliveryDelay: 0 }))).toMatchObject({
                maxTtl: '0 (no limit)', maxRedelivery: '0 (no limit)', deliveryDelay: '0 s',
            });
        });

        it('shows a dash for each of them the broker did not report, and None for no dead message queue', () => {
            const texts = textsOf(makeRow(UNREPORTED));
            expect(texts.deadMessageQueue).toBe('None');
            expect(Object.entries(texts).filter(([, text]) => text !== '-').map(([id]) => id)).toEqual(['deadMessageQueue']);
        });

        it('writes a hostile owner as text', () => {
            const tbody = bodyTable(bodyHtml([makeRow({ owner: '<img src=x onerror=alert(1)>' })], visibleColumns(new Set(['owner'])), new Map(), 'none'));
            expect(tbody.querySelector('img')).toBeNull();
            expect(tbody.querySelectorAll('td')[2].textContent).toBe('<img src=x onerror=alert(1)>');
        });

        it('writes the size of a change as its column is written', () => {
            const row = makeRow();
            const deltas: RowDeltas = new Map([[rowKey(row), { quotaUsed: 45.3 - 45.2, quotaMb: -1000 * 1048576, maxTtl: 60 }]]);
            const tds = bodyTable(bodyHtml([row], visibleColumns(new Set(['quotaUsed', 'quotaMb', 'maxTtl'])), deltas, 'none')).querySelectorAll('td');
            expect([...tds].slice(2).map(td => td.getAttribute('title'))).toEqual([
                'Rose by 0.1% since the last poll', 'Fell by 1,000 MB since the last poll', 'Rose by 60 s since the last poll',
            ]);
        });

        it.each([
            [true, true, 'Enabled', false, 'Incoming: On. Outgoing: On.'],
            [true, false, 'Incoming only', true, 'Incoming: On. Outgoing: Off.'],
            [false, true, 'Outgoing only', true, 'Incoming: Off. Outgoing: On.'],
            [false, false, 'Disabled', true, 'Incoming: Off. Outgoing: Off.'],
            [null, false, '-', false, 'Incoming: not reported. Outgoing: Off.'],
        ])('writes incoming %s and outgoing %s as %s, warning unless both are on, with both in the title', (ingress, egress, text, warned, title) => {
            const td = bodyTable(bodyHtml([makeRow({ ingress, egress })], visibleColumns(new Set(['status'])), new Map(), 'none')).querySelectorAll('td')[2];
            expect(td.textContent).toBe(text);
            expect(td.querySelector('span.qmon-flag-off') !== null).toBe(warned);
            expect(td.getAttribute('title')).toBe(title);
        });

        it('shows a dash for a value the broker did not report', () => {
            const row = makeRow({ msgs: null, usage: null, topicCount: null });
            const tds = bodyTable(bodyHtml([row], columns, new Map(), 'none')).querySelectorAll('td');
            expect(tds[2].textContent).toBe('-');
            expect(tds[3].textContent).toBe('-');
            expect(tds[4].textContent).toBe('-');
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

    describe('formatPercent', () => {
        it.each([[0, '0%'], [0.5, '0.5%'], [45.3, '45.3%'], [100, '100%']])('writes %d as %s', (value, expected) => {
            expect(formatPercent(value)).toBe(expected);
        });
    });

    describe('limitFormat', () => {
        it('writes a number with its unit, and zero as no limit', () => {
            expect(limitFormat(' s')(3600)).toBe('3,600 s');
            expect(limitFormat(' s')(0)).toBe('0 (no limit)');
        });
    });
});
