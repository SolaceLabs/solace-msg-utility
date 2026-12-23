/**
 * Pure pieces of the Queue Monitor table: the column set, sorting, the
 * filter row, the column widths, the change marks and the HTML strings. No DOM access; the
 * module puts the strings where they belong.
 */
import { escapeHtml, formatBytes } from '../../core/utils';
import { rowKey, type QueueRow } from './parse';

export type ColumnKind = 'text' | 'num' | 'bytes' | 'percent' | 'flag' | 'status';

/**
 * A column shows one field of the row, except `status`, which joins the row's
 * two directions, and `quotaUsed`, which is worked out from the spool usage and
 * the quota.
 */
export type ColumnId = Exclude<keyof QueueRow, 'ingress' | 'egress'> | 'status' | 'quotaUsed';

/** The groups of the optional columns, in column order. */
export const GROUPS = ['Spool', 'In and out', 'Consumers', 'Message handling', 'Ownership'] as const;

export interface ColumnDef {
    id: ColumnId;
    label: string;
    kind: ColumnKind;
    group: '' | typeof GROUPS[number];
    /** Always shown, first, and in view while the table scrolls sideways: vpn, queue. */
    fixed?: true;
    /** Shown until the user chooses otherwise. */
    shown?: true;
    /** The width of the column where it is not its kind's. */
    width?: keyof typeof WIDTH_REM;
    /** Writes a number of the column where it is not written as its kind is. */
    format?: (value: number) => string;
    /** The text of a null value where null has a meaning of its own; a dash otherwise. */
    none?: string;
}

const MB = 1024 ** 2;

export const COLUMNS: readonly ColumnDef[] = [
    { id: 'vpn', label: 'VPN', kind: 'text', group: '', fixed: true, width: 'vpn' },
    { id: 'queue', label: 'Queue', kind: 'text', group: '', fixed: true, width: 'queue' },
    { id: 'msgs', label: 'Messages', kind: 'num', group: 'Spool', shown: true },
    { id: 'usage', label: 'Spool usage', kind: 'bytes', group: 'Spool', shown: true },
    { id: 'highWater', label: 'Highest usage', kind: 'bytes', group: 'Spool' },
    { id: 'quotaUsed', label: 'Quota used', kind: 'percent', group: 'Spool' },
    // In MB, as the broker is configured; it filters as every bytes column does.
    { id: 'quotaMb', label: 'Quota', kind: 'bytes', group: 'Spool', format: bytes => `${formatCount(bytes / MB)} MB` },
    { id: 'maxMsgSize', label: 'Max message size', kind: 'bytes', group: 'Spool' },
    { id: 'topicCount', label: 'Subscriptions', kind: 'num', group: 'In and out', shown: true, width: 'wide' },
    { id: 'binds', label: 'Consumers', kind: 'num', group: 'In and out', shown: true },
    { id: 'status', label: 'Status', kind: 'status', group: 'In and out', shown: true },
    { id: 'unacked', label: 'Unacknowledged', kind: 'num', group: 'Consumers', width: 'wider' },
    { id: 'access', label: 'Access type', kind: 'text', group: 'Consumers' },
    { id: 'maxBinds', label: 'Max consumers', kind: 'num', group: 'Consumers' },
    { id: 'maxUnacked', label: 'Max unacknowledged per consumer', kind: 'num', group: 'Consumers', width: 'wider' },
    { id: 'deadMessageQueue', label: 'Dead message queue', kind: 'text', group: 'Message handling', none: 'None' },
    { id: 'respectTtl', label: 'Respect TTL', kind: 'flag', group: 'Message handling' },
    { id: 'maxTtl', label: 'Max TTL', kind: 'num', group: 'Message handling', format: limitFormat(' s') },
    { id: 'redelivery', label: 'Redelivery', kind: 'flag', group: 'Message handling' },
    { id: 'maxRedelivery', label: 'Max redeliveries', kind: 'num', group: 'Message handling', width: 'wide', format: limitFormat('') },
    { id: 'deliveryDelay', label: 'Delivery delay', kind: 'num', group: 'Message handling', format: seconds => `${formatCount(seconds)} s` },
    { id: 'rejectOnDiscard', label: 'Reject to sender on discard', kind: 'flag', group: 'Message handling' },
    { id: 'owner', label: 'Owner', kind: 'text', group: 'Ownership' },
    { id: 'permission', label: 'Permission for other users', kind: 'text', group: 'Ownership' },
    { id: 'durable', label: 'Durable', kind: 'flag', group: 'Ownership' },
];

/** The Status column's values, at the index `statusRank` gives: from nothing moving to both directions on. */
export const STATUSES = [
    { id: 'disabled', label: 'Disabled' },
    { id: 'incoming', label: 'Incoming only' },
    { id: 'outgoing', label: 'Outgoing only' },
    { id: 'enabled', label: 'Enabled' },
] as const;

/** A yes-or-no column's values, at the index its flag gives as a number. */
const FLAGS = [
    { id: 'no', label: 'No' },
    { id: 'yes', label: 'Yes' },
] as const;

/** What the filter of a column with a fixed set of values offers, each at the index `columnValue` gives it. */
const CHOICES: Partial<Record<ColumnKind, readonly { id: string; label: string }[]>> = { status: STATUSES, flag: FLAGS };

/** Where the row's incoming and outgoing states put it in `STATUSES`; null when the broker did not report one of them. */
export function statusRank(row: QueueRow): number | null {
    if (row.ingress === null || row.egress === null) return null;
    return (row.ingress ? 1 : 0) + (row.egress ? 2 : 0);
}

/**
 * The share of its quota the queue's spool uses, 0 to 100 with one decimal, so
 * a filter and a change mark see the figure that is shown; null when either
 * figure is unknown or the quota is nil.
 */
export function quotaPercent(row: Pick<QueueRow, 'usage' | 'quotaMb'>): number | null {
    if (row.usage === null || !row.quotaMb) return null;
    return Math.min(100, Math.round((row.usage / (row.quotaMb * MB)) * 1000) / 10);
}

/** What a column sorts, filters and compares by: bytes for every bytes column, and a flag as 0 or 1. */
function columnValue(row: QueueRow, id: ColumnId): string | number | null {
    if (id === 'status') return statusRank(row);
    if (id === 'quotaUsed') return quotaPercent(row);
    if (id === 'quotaMb') return row.quotaMb === null ? null : row.quotaMb * MB;
    const value = row[id];
    return typeof value === 'boolean' ? Number(value) : value;
}

/** Ids of the optional columns shown until the user chooses otherwise. */
export const DEFAULT_COLUMNS: readonly string[] = COLUMNS.filter(c => !c.fixed && c.shown).map(c => c.id);

/** The optional columns, in order. */
export const CHOOSABLE_COLUMNS: readonly ColumnDef[] = COLUMNS.filter(c => !c.fixed);

/** At most this many rows are put in the table; the rest are summarised in a note. */
export const MAX_RENDERED_ROWS = 500;

export interface SortState { col: ColumnId; dir: 'asc' | 'desc' }

export const DEFAULT_SORT: SortState = { col: 'vpn', dir: 'asc' };

/** Per row key, the change of each number since the previous poll (now minus before). */
export type RowDeltas = Map<string, Partial<Record<ColumnId, number>>>;

const KIND_OF = new Map<ColumnId, ColumnKind>(COLUMNS.map(c => [c.id, c.kind]));

const UP = '<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M5 1 L9 9 H1 Z" fill="currentColor"></path></svg>';
const DOWN = '<svg width="9" height="9" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1 H9 L5 9 Z" fill="currentColor"></path></svg>';
const SORT_ICON = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>';

/** The fixed columns plus the chosen ones, in column order. */
export function visibleColumns(chosen: ReadonlySet<string>): ColumnDef[] {
    return COLUMNS.filter(c => c.fixed || chosen.has(c.id));
}

/**
 * The same column flips direction. Another starts descending when it holds
 * numbers, and ascending otherwise: names from A, No before Yes, and the queues
 * that are not fully enabled first.
 */
export function nextSort(current: SortState, col: ColumnId): SortState {
    if (current.col === col) return { col, dir: current.dir === 'asc' ? 'desc' : 'asc' };
    return { col, dir: isMeasure(KIND_OF.get(col)) ? 'desc' : 'asc' };
}

function compareValues(a: string | number, b: string | number): number {
    return typeof a === 'string' ? a.localeCompare(String(b)) : a - Number(b);
}

/**
 * A sorted copy. A null value sorts after every other value in both
 * directions; ties break by VPN then queue, ascending.
 */
export function sortRows(rows: readonly QueueRow[], sort: SortState): QueueRow[] {
    const sign = sort.dir === 'asc' ? 1 : -1;
    return [...rows].sort((a, b) => {
        const x = columnValue(a, sort.col);
        const y = columnValue(b, sort.col);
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

/** The units a kind of column takes in its filter, in upper case, and the size of each. */
const UNITS: Partial<Record<ColumnKind, Readonly<Record<string, number>>>> = {
    bytes: { B: 1, KB: 1024, MB, GB: 1024 ** 3 },
    percent: { '%': 1 },
};

const FILTER_PATTERN = /^(>=|<=|>|<|=)?\s*(\d+(?:\.\d+)?)\s*([a-z]+|%)?$/i;

/**
 * Read the text typed in a number column's filter: an optional operator
 * (no operator means `=`), a number and an optional unit: B, KB, MB or GB
 * (powers of 1024) for a bytes column, % for a percent column. Blank gives
 * `test: null` (no filtering); anything else that does not fit is `ok: false`.
 */
export function numberFilter(text: string, kind: ColumnKind): { ok: true; test: ((value: number) => boolean) | null } | { ok: false } {
    const trimmed = text.trim();
    if (!trimmed) return { ok: true, test: null };
    const m = FILTER_PATTERN.exec(trimmed);
    const unit = m?.[3] ? UNITS[kind]?.[m[3].toUpperCase()] : 1;
    if (!m || unit === undefined) return { ok: false };
    const compare = OPERATORS[m[1] ?? '='];
    const limit = Number(m[2]) * unit;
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
        const choices = CHOICES[col.kind];
        if (choices) {
            const wanted = choices.findIndex(c => c.id === text);
            if (wanted >= 0) tests.push(row => columnValue(row, col.id) === wanted);
        } else if (isMeasure(col.kind)) {
            const parsed = numberFilter(text, col.kind);
            if (parsed.ok && parsed.test) {
                const test = parsed.test;
                tests.push(row => {
                    const value = columnValue(row, col.id);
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
        const changes: Partial<Record<ColumnId, number>> = {};
        let any = false;
        for (const col of COLUMNS) {
            if (!isMeasure(col.kind)) continue;
            const was = columnValue(before, col.id);
            const now = columnValue(row, col.id);
            if (typeof was === 'number' && typeof now === 'number' && was !== now) {
                changes[col.id] = now - was;
                any = true;
            }
        }
        if (any) deltas.set(rowKey(row), changes);
    }
    return deltas;
}

/** Whether a kind of column holds numbers: right-aligned, filtered by a comparison and marked when they move. */
function isMeasure(kind: ColumnKind | undefined): boolean {
    return kind === 'num' || kind === 'bytes' || kind === 'percent';
}

/** What an empty filter box of a number column suggests; escaped. */
const PLACEHOLDERS: Partial<Record<ColumnKind, string>> = { num: '&gt;1000', bytes: '&gt;10MB', percent: '&gt;80%' };

function filterCell(col: ColumnDef, text: string): string {
    const label = escapeHtml(`Filter ${col.label}`);
    if (isMeasure(col.kind)) {
        return `<input type="text" class="form-control" data-filter="${col.id}" value="${escapeHtml(text)}" autocomplete="off" placeholder="${PLACEHOLDERS[col.kind]}" aria-label="${label}">`;
    }
    const choices = CHOICES[col.kind];
    if (choices) {
        const option = (value: string, name: string): string =>
            `<option value="${value}"${text === value ? ' selected' : ''}>${name}</option>`;
        return `<select class="form-control" data-filter="${col.id}" aria-label="${label}">${option('', 'Any')}${[...choices].reverse().map(c => option(c.id, c.label)).join('')}</select>`;
    }
    return '';
}

/**
 * The widths a column can have, in rem. `styles.css` gives the same figures to the `.qmon-col-*`
 * classes, except Queue: it has no width there and takes what the others leave, so its figure here is
 * the least it is left with. VPN (120px) and Queue (150px) keep theirs with Fit to window on too.
 */
const WIDTH_REM = { vpn: 7.5, queue: 9.375, num: 7.25, wide: 8.5, wider: 9.5, text: 10, status: 8 } as const;

function widthKey(col: ColumnDef): keyof typeof WIDTH_REM {
    if (col.width) return col.width;
    return col.kind === 'text' || col.kind === 'status' ? col.kind : 'num';
}

/** One `<col>` per column. Its class carries the width, so no cell's text can change it. */
export function colsHtml(columns: readonly ColumnDef[]): string {
    return columns.map(c => `<col class="qmon-col-${widthKey(c)}">`).join('');
}

/** The width, in rem, these columns take at their full size. A narrower frame scrolls sideways, or squeezes all but VPN and Queue (`.qmon-table-fit`). */
export function columnsWidthRem(columns: readonly ColumnDef[]): number {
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
        `<th scope="col" data-col="${c.id}" class="qmon-heading${isMeasure(c.kind) ? ' qmon-num' : ''}${edge(c)}">`
        + `<button type="button" class="qmon-sort" data-sort="${c.id}">${escapeHtml(c.label)}${SORT_ICON}</button></th>`,
    ).join('');
    const filterRow = columns.map(c => `<th${starts.has(c.id) ? ' class="qmon-group-start"' : ''}>${filterCell(c, filters[c.id] ?? '')}</th>`).join('');
    return `<tr class="qmon-group-row">${groupRow}</tr><tr>${headingRow}</tr><tr class="qmon-filter-row">${filterRow}</tr>`;
}

export function formatCount(value: number): string {
    return value.toLocaleString('en-GB');
}

/** A percentage with at most one decimal: `0.5%`, `45.3%`, `100%`. */
export function formatPercent(value: number): string {
    return `${value.toLocaleString('en-GB', { maximumFractionDigits: 1 })}%`;
}

/** Writes a limit where 0 means none, with `unit` after any other number. */
export function limitFormat(unit: string): (value: number) => string {
    return value => (value === 0 ? '0 (no limit)' : `${formatCount(value)}${unit}`);
}

/** How a number of the column is written. */
function formatOf(col: ColumnDef): (value: number) => string {
    if (col.format) return col.format;
    if (col.kind === 'bytes') return formatBytes;
    return col.kind === 'percent' ? formatPercent : formatCount;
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

function directionText(on: boolean | null): string {
    return on === null ? 'not reported' : on ? 'On' : 'Off';
}

/** The row's status; its hover title gives the two directions apart. */
function statusCell(row: QueueRow): string {
    const rank = statusRank(row);
    const title = `Incoming: ${directionText(row.ingress)}. Outgoing: ${directionText(row.egress)}.`;
    if (rank === null) return `<td title="${title}">-</td>`;
    const { id, label } = STATUSES[rank];
    return `<td title="${title}">${id === 'enabled' ? label : `<span class="qmon-flag-off">${label}</span>`}</td>`;
}

function cellHtml(col: ColumnDef, row: QueueRow, delta: number | undefined): string {
    if (col.id === 'queue') {
        // The name opens the queue's popup; the vpn and name travel in data attributes, escaped.
        return `<td><button type="button" class="qmon-link" data-vpn="${escapeHtml(row.vpn)}" data-queue="${escapeHtml(row.queue)}">${escapeHtml(row.queue)}</button></td>`;
    }
    if (col.kind === 'status') return statusCell(row);
    const value = columnValue(row, col.id);
    if (!isMeasure(col.kind)) {
        // Text, or a flag: the one kind left whose value is a number.
        const text = typeof value === 'number' ? FLAGS[value].label : value ?? col.none ?? '-';
        return `<td>${escapeHtml(text)}</td>`;
    }
    const format = formatOf(col);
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
