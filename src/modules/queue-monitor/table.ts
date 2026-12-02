/**
 * Pure pieces of the Queue Monitor table: the column set, sorting, the
 * filter row, the column widths, the change marks and the HTML strings. No DOM access; the
 * module puts the strings where they belong.
 */
import { escapeHtml, formatBytes } from '../../core/utils';
import { rowKey, type QueueRow } from './parse';

export type ColumnKind = 'text' | 'num' | 'bytes' | 'flag';

export interface ColumnDef {
    id: keyof QueueRow;
    label: string;
    kind: ColumnKind;
    group: '' | 'Spool' | 'Consumers';
    /** Always shown: vpn, queue. */
    fixed?: true;
    /** Shown until the user chooses otherwise. */
    shown?: true;
}

export const COLUMNS: readonly ColumnDef[] = [
    { id: 'vpn', label: 'VPN', kind: 'text', group: '', fixed: true },
    { id: 'queue', label: 'Queue', kind: 'text', group: '', fixed: true },
    { id: 'msgs', label: 'Messages', kind: 'num', group: 'Spool', shown: true },
    { id: 'usage', label: 'Spool usage', kind: 'bytes', group: 'Spool', shown: true },
    { id: 'highWater', label: 'Highest usage', kind: 'bytes', group: 'Spool', shown: true },
    { id: 'binds', label: 'Consumers', kind: 'num', group: 'Consumers', shown: true },
    { id: 'ingress', label: 'Incoming', kind: 'flag', group: 'Consumers', shown: true },
    { id: 'egress', label: 'Outgoing', kind: 'flag', group: 'Consumers', shown: true },
];

/** Ids of the optional columns shown until the user chooses otherwise. */
export const DEFAULT_COLUMNS: readonly string[] = COLUMNS.filter(c => !c.fixed && c.shown).map(c => c.id);

/** The optional columns, in order. */
export const CHOOSABLE_COLUMNS: readonly ColumnDef[] = COLUMNS.filter(c => !c.fixed);

/** At most this many rows are put in the table; the rest are summarised in a note. */
export const MAX_RENDERED_ROWS = 500;

export interface SortState { col: keyof QueueRow; dir: 'asc' | 'desc' }

export const DEFAULT_SORT: SortState = { col: 'vpn', dir: 'asc' };

/** Per row key, the change of each number since the previous poll (now minus before). */
export type RowDeltas = Map<string, Partial<Record<keyof QueueRow, number>>>;

const KIND_OF = new Map<keyof QueueRow, ColumnKind>(COLUMNS.map(c => [c.id, c.kind]));

const UP = '<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 L9 9 H1 Z" fill="currentColor"></path></svg>';
const DOWN = '<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1 H9 L5 9 Z" fill="currentColor"></path></svg>';
const SORT_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>';

/** The fixed columns plus the chosen ones, in column order. */
export function visibleColumns(chosen: ReadonlySet<string>): ColumnDef[] {
    return COLUMNS.filter(c => c.fixed || chosen.has(c.id));
}

/** The same column flips direction; another starts ascending for text and descending otherwise. */
export function nextSort(current: SortState, col: keyof QueueRow): SortState {
    if (current.col === col) return { col, dir: current.dir === 'asc' ? 'desc' : 'asc' };
    return { col, dir: KIND_OF.get(col) === 'text' ? 'asc' : 'desc' };
}

function compareValues(a: string | number | boolean, b: string | number | boolean): number {
    return typeof a === 'string' ? a.localeCompare(String(b)) : Number(a) - Number(b);
}

/**
 * A sorted copy. A null value sorts after every other value in both
 * directions; ties break by VPN then queue, ascending.
 */
export function sortRows(rows: readonly QueueRow[], sort: SortState): QueueRow[] {
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
        const x = a[sort.col];
        const y = b[sort.col];
        if (x !== null && y !== null) {
            const diff = compareValues(x, y) * sign;
            if (diff) return diff;
        } else if (x !== y) {
            return x === null ? 1 : -1;
        }
        return a.vpn.localeCompare(b.vpn) || a.queue.localeCompare(b.queue);
    });
}

const OPERATORS: Record<string, (value: number, limit: number) => boolean> = {
    '>=': (v, n) => v >= n,
    '<=': (v, n) => v <= n,
    '>': (v, n) => v > n,
    '<': (v, n) => v < n,
    '=': (v, n) => v === n,
};

const UNITS: Record<string, number> = { B: 1, KB: 1024, MB: 1024 ** 2, GB: 1024 ** 3 };

const FILTER_PATTERN = /^(>=|<=|>|<|=)?\s*(\d+(?:\.\d+)?)\s*(B|KB|MB|GB)?$/i;

/**
 * Read the text typed in a number column's filter: an optional operator
 * (no operator means `=`), a number and, for a bytes column, an optional unit
 * (B, KB, MB, GB; powers of 1024). Blank gives `test: null` (no filtering);
 * anything else that does not fit is `ok: false`.
 */
export function numberFilter(text: string, kind: ColumnKind): { ok: true; test: ((value: number) => boolean) | null } | { ok: false } {
    const trimmed = text.trim();
    if (!trimmed) return { ok: true, test: null };
    const m = FILTER_PATTERN.exec(trimmed);
    if (!m || (m[3] && kind !== 'bytes')) return { ok: false };
    const compare = OPERATORS[m[1] ?? '='];
    const limit = Number(m[2]) * (m[3] ? UNITS[m[3].toUpperCase()] : 1);
    return { ok: true, test: value => compare(value, limit) };
}

/**
 * Keep the rows that pass every column filter. `filters` maps a column id to
 * the text typed in its filter; a number text that does not parse filters
 * nothing, and a null value fails any test. Text columns have no filter.
 */
export function filterRows(rows: readonly QueueRow[], filters: Readonly<Record<string, string>>): QueueRow[] {
    const tests: ((row: QueueRow) => boolean)[] = [];
    for (const col of COLUMNS) {
        const text = filters[col.id] ?? '';
        if (col.kind === 'flag') {
            if (text === 'on' || text === 'off') tests.push(row => row[col.id] === (text === 'on'));
        } else if (col.kind !== 'text') {
            const parsed = numberFilter(text, col.kind);
            if (parsed.ok && parsed.test) {
                const test = parsed.test;
                tests.push(row => {
                    const value = row[col.id];
                    return typeof value === 'number' && test(value);
                });
            }
        }
    }
    return rows.filter(row => tests.every(test => test(row)));
}

/** For each row also in `previous`, the change of every number column whose two values are known and differ. */
export function diffRows(previous: ReadonlyMap<string, QueueRow>, rows: readonly QueueRow[]): RowDeltas {
    const deltas: RowDeltas = new Map();
    for (const row of rows) {
        const before = previous.get(rowKey(row));
        if (!before) continue;
        const changes: Partial<Record<keyof QueueRow, number>> = {};
        let any = false;
        for (const col of COLUMNS) {
            if (col.kind !== 'num' && col.kind !== 'bytes') continue;
            const was = before[col.id];
            const now = row[col.id];
            if (typeof was === 'number' && typeof now === 'number' && was !== now) {
                changes[col.id] = now - was;
                any = true;
            }
        }
        if (any) deltas.set(rowKey(row), changes);
    }
    return deltas;
}

function isMeasure(col: ColumnDef): boolean {
    return col.kind === 'num' || col.kind === 'bytes';
}

function filterCell(col: ColumnDef, text: string): string {
    const label = escapeHtml(`Filter ${col.label}`);
    if (isMeasure(col)) {
        const placeholder = col.kind === 'bytes' ? '&gt;10MB' : '&gt;1000';
        return `<input type="text" class="form-control" data-filter="${col.id}" value="${escapeHtml(text)}" autocomplete="off" placeholder="${placeholder}" aria-label="${label}">`;
    }
    if (col.kind === 'flag') {
        const option = (value: string, name: string): string =>
            `<option value="${value}"${text === value ? ' selected' : ''}>${name}</option>`;
        return `<select class="form-control" data-filter="${col.id}" aria-label="${label}">${option('', 'Any')}${option('on', 'On')}${option('off', 'Off')}</select>`;
    }
    return '';
}

/**
 * The width of each kind of column, in rem. `styles.css` gives the same figures to the `.qmon-col-*`
 * classes, except Queue: it has no width there and takes what the others leave, so its figure here is
 * the least it is left with.
 */
const WIDTH_REM = { vpn: 7.5, queue: 6, num: 7.25, flag: 6.5 } as const;

function widthKey(col: ColumnDef): keyof typeof WIDTH_REM {
    if (col.id === 'vpn' || col.id === 'queue') return col.id;
    return col.kind === 'flag' ? 'flag' : 'num';
}

/** One `<col>` per column. Its class carries the width, so no cell's text can change it. */
export function colsHtml(columns: readonly ColumnDef[]): string {
    return columns.map(c => `<col class="qmon-col-${widthKey(c)}">`).join('');
}

/** The least width, in rem, of a table that holds these columns; a narrower frame scrolls sideways. */
export function tableMinWidthRem(columns: readonly ColumnDef[]): number {
    return columns.reduce((sum, c) => sum + WIDTH_REM[widthKey(c)], 0);
}

/** The three header rows: column groups, sortable headings and the filter row. */
export function headHtml(columns: readonly ColumnDef[], filters: Readonly<Record<string, string>>): string {
    const groups: { name: string; span: number }[] = [];
    for (const col of columns) {
        const last = groups[groups.length - 1];
        if (last && last.name === col.group) last.span += 1;
        else groups.push({ name: col.group, span: 1 });
    }
    const groupRow = groups.map(g => `<th colspan="${g.span}" scope="colgroup">${escapeHtml(g.name)}</th>`).join('');
    // The first column of every group but the first carries the group's dividing line down to the filters.
    const starts = new Set(columns.filter((c, i) => i > 0 && c.group !== columns[i - 1].group).map(c => c.id));
    const edge = (c: ColumnDef): string => (starts.has(c.id) ? ' qmon-group-start' : '');
    const headingRow = columns.map(c =>
        `<th scope="col" data-col="${c.id}" class="qmon-heading${isMeasure(c) ? ' qmon-num' : ''}${edge(c)}">`
        + `<button type="button" class="qmon-sort" data-sort="${c.id}">${escapeHtml(c.label)}${SORT_ICON}</button></th>`,
    ).join('');
    const filterRow = columns.map(c => `<th${starts.has(c.id) ? ' class="qmon-group-start"' : ''}>${filterCell(c, filters[c.id] ?? '')}</th>`).join('');
    return `<tr class="qmon-group-row">${groupRow}</tr><tr>${headingRow}</tr><tr class="qmon-filter-row">${filterRow}</tr>`;
}

export function formatCount(value: number): string {
    return value.toLocaleString('en-GB');
}

/**
 * The tint class, the hover title and the arrow of a number that moved by
 * `delta` since the last poll; all three are empty when it did not move.
 * `format` writes the size of the move, as the number itself is written.
 */
export function changeMark(delta: number | undefined, format: (value: number) => string): { cls: string; title: string; arrow: string } {
    if (!delta) return { cls: '', title: '', arrow: '' };
    return {
        cls: delta > 0 ? ' qmon-rose' : ' qmon-fell',
        title: ` title="${delta > 0 ? 'Rose' : 'Fell'} by ${escapeHtml(format(Math.abs(delta)))} since the last poll"`,
        arrow: delta > 0 ? UP : DOWN,
    };
}

function cellHtml(col: ColumnDef, row: QueueRow, delta: number | undefined): string {
    const value = row[col.id];
    if (col.id === 'queue') {
        // The name opens the queue's popup; the vpn and name travel in data attributes, escaped.
        return `<td><button type="button" class="qmon-link" data-vpn="${escapeHtml(row.vpn)}" data-queue="${escapeHtml(row.queue)}">${escapeHtml(row.queue)}</button></td>`;
    }
    if (col.kind === 'text') return `<td>${escapeHtml(String(value))}</td>`;
    if (col.kind === 'flag') {
        return `<td>${value === null ? '-' : value ? 'On' : '<span class="qmon-flag-off">Off</span>'}</td>`;
    }
    const format = col.kind === 'bytes' ? formatBytes : formatCount;
    const change = changeMark(delta, format);
    const shown = typeof value === 'number' ? escapeHtml(format(value)) : '-';
    return `<td class="qmon-num${change.cls}"${change.title}><span>${shown}</span><span class="qmon-mark">${change.arrow}</span></td>`;
}

/** One `<tr>` per row (at most MAX_RENDERED_ROWS), a note when more were cut, or the empty row. */
export function bodyHtml(rows: readonly QueueRow[], columns: readonly ColumnDef[], deltas: RowDeltas, emptyText: string): string {
    const span = columns.length;
    if (rows.length === 0) return `<tr class="qmon-empty"><td colspan="${span}">${escapeHtml(emptyText)}</td></tr>`;
    const html = rows.slice(0, MAX_RENDERED_ROWS).map(row => {
        const changes = deltas.get(rowKey(row));
        return `<tr>${columns.map(col => cellHtml(col, row, changes?.[col.id])).join('')}</tr>`;
    }).join('');
    if (rows.length <= MAX_RENDERED_ROWS) return html;
    return `${html}<tr class="qmon-more"><td colspan="${span}">Showing the first ${MAX_RENDERED_ROWS} of ${formatCount(rows.length)} queues. Narrow the filters to see the rest.</td></tr>`;
}
