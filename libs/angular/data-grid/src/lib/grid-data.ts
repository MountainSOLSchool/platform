export interface GridColumn<T> {
    key: string;
    header: string;
    /** Shown as currency, right-aligned, and sorted as a number. */
    money?: boolean;
    /** Long text runs onto more lines instead of being cut off. */
    wrap?: boolean;
    /** Raw value for copy/export: plain numbers and dates so Sheets parses them. */
    value: (row: T) => string;
}

export interface GridSort {
    key: string;
    direction: 'asc' | 'desc';
}

export interface CellPoint {
    row: number;
    col: number;
}

export interface CellRange {
    rowStart: number;
    rowEnd: number;
    colStart: number;
    colEnd: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `yyyy-mm-dd hh:mm` in the viewer's time zone; Google Sheets reads this as a date. */
export function formatDate(date: string | number): string {
    if (!date) {
        return '';
    }
    const d = new Date(date);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Plain, so Sheets reads a number. Old records can have no amount. */
export const formatMoney = (amount: number | null | undefined): string =>
    amount === null || amount === undefined ? '' : Number(amount).toFixed(2);

export function matchesSearch<T>(
    row: T,
    columns: ReadonlyArray<GridColumn<T>>,
    search: string
): boolean {
    const q = search.trim().toLowerCase();
    return !q || columns.some((c) => c.value(row).toLowerCase().includes(q));
}

/** Blank cells go last in either direction, so they never bury the rest. */
export function sortRows<T>(
    rows: ReadonlyArray<T>,
    columns: ReadonlyArray<GridColumn<T>>,
    sort: GridSort | undefined
): Array<T> {
    const column = columns.find(({ key }) => key === sort?.key);
    if (!sort || !column) {
        return [...rows];
    }
    const sign = sort.direction === 'asc' ? 1 : -1;
    return rows
        .map((row) => ({ row, value: column.value(row) }))
        .sort((a, b) => {
            if (!a.value || !b.value) {
                return Number(!a.value) - Number(!b.value);
            }
            return (
                sign *
                (column.money
                    ? Number(a.value) - Number(b.value)
                    : a.value.localeCompare(b.value, undefined, {
                          numeric: true,
                          sensitivity: 'base',
                      }))
            );
        })
        .map(({ row }) => row);
}

/** Up, then down, then back to how the rows came. */
export function nextSort(
    sort: GridSort | undefined,
    key: string
): GridSort | undefined {
    if (sort?.key !== key) {
        return { key, direction: 'asc' };
    }
    return sort.direction === 'asc' ? { key, direction: 'desc' } : undefined;
}

export function rangeBetween(a: CellPoint, b: CellPoint): CellRange {
    return {
        rowStart: Math.min(a.row, b.row),
        rowEnd: Math.max(a.row, b.row),
        colStart: Math.min(a.col, b.col),
        colEnd: Math.max(a.col, b.col),
    };
}

export function inRange(
    range: CellRange | undefined,
    row: number,
    col: number
): boolean {
    return (
        !!range &&
        row >= range.rowStart &&
        row <= range.rowEnd &&
        col >= range.colStart &&
        col <= range.colEnd
    );
}

/**
 * Families type names and notes, and Sheets and Excel run text starting with
 * =, +, - or @ as a formula. A leading apostrophe makes them read it as text.
 */
function exported<T>({ money, value }: GridColumn<T>, row: T): string {
    const text = value(row);
    return !money && /^\s*[=+\-@]/.test(text) ? `'${text}` : text;
}

const tsvCell = (value: string) => value.replace(/[\t\r\n]+/g, ' ');

/** Tab-separated, so a paste into Google Sheets fills one cell per value. */
export function toTsv<T>(
    rows: ReadonlyArray<T>,
    columns: ReadonlyArray<GridColumn<T>>,
    range?: CellRange
): string {
    const { rowStart, rowEnd, colStart, colEnd } = range ?? {
        rowStart: 0,
        rowEnd: rows.length - 1,
        colStart: 0,
        colEnd: columns.length - 1,
    };
    const picked = columns.slice(colStart, colEnd + 1);
    return rows
        .slice(rowStart, rowEnd + 1)
        .map((row) => picked.map((c) => tsvCell(exported(c, row))).join('\t'))
        .join('\n');
}

export function toTsvWithHeaders<T>(
    rows: ReadonlyArray<T>,
    columns: ReadonlyArray<GridColumn<T>>
): string {
    const headers = columns.map((c) => c.header).join('\t');
    return `${headers}\n${toTsv(rows, columns)}`;
}

const csvCell = (value: string) =>
    /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export function toCsv<T>(
    rows: ReadonlyArray<T>,
    columns: ReadonlyArray<GridColumn<T>>
): string {
    return [
        columns.map((c) => csvCell(c.header)).join(','),
        ...rows.map((row) =>
            columns.map((c) => csvCell(exported(c, row))).join(',')
        ),
    ].join('\r\n');
}
