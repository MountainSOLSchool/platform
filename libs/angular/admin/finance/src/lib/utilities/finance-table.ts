import {
    NOT_IN_BRAINTREE,
    netAmount,
    type FinanceTransaction,
} from '@sol/ts/firebase/api-types';

export interface FinanceColumn {
    key: string;
    header: string;
    numeric?: boolean;
    /** Raw value for copy/export: plain numbers and dates so Sheets parses them. */
    value: (t: FinanceTransaction) => string;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** `yyyy-mm-dd hh:mm` in the viewer's time zone; Google Sheets reads this as a date. */
export function formatDate(iso: string): string {
    if (!iso) {
        return '';
    }
    const d = new Date(iso);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const money = (n: number) => (n ? n.toFixed(2) : '');

export const FINANCE_COLUMNS: FinanceColumn[] = [
    { key: 'date', header: 'Date', value: (t) => formatDate(t.date) },
    {
        key: 'amount',
        header: 'Amount',
        numeric: true,
        value: (t) => t.amount.toFixed(2),
    },
    {
        key: 'refunded',
        header: 'Refunded',
        numeric: true,
        value: (t) => money(t.refundedAmount),
    },
    {
        key: 'net',
        header: 'Net',
        numeric: true,
        value: (t) => netAmount(t).toFixed(2),
    },
    { key: 'category', header: 'Category', value: (t) => t.categoryName },
    { key: 'payer', header: 'Payer', value: (t) => t.payerName },
    { key: 'email', header: 'Email', value: (t) => t.payerEmail },
    { key: 'details', header: 'Details', value: (t) => t.details },
    {
        key: 'method',
        header: 'Method',
        value: (t) => t.method.replace('_', ' '),
    },
    { key: 'source', header: 'Source', value: (t) => t.sourceLabel },
    {
        key: 'status',
        header: 'Status',
        value: (t) =>
            t.braintreeStatus === NOT_IN_BRAINTREE
                ? 'Not in Braintree'
                : (t.braintreeStatus ?? t.status),
    },
    {
        key: 'invoice',
        header: 'Invoice #',
        value: (t) => t.invoiceNumber ?? '',
    },
    {
        key: 'transactionId',
        header: 'Braintree ID',
        value: (t) => t.transactionId,
    },
];

export interface CellRange {
    rowStart: number;
    rowEnd: number;
    colStart: number;
    colEnd: number;
}

export interface CellPoint {
    row: number;
    col: number;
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
) {
    return (
        !!range &&
        row >= range.rowStart &&
        row <= range.rowEnd &&
        col >= range.colStart &&
        col <= range.colEnd
    );
}

const tsvCell = (value: string) => value.replace(/[\t\r\n]+/g, ' ');

/** Tab-separated, so a paste into Google Sheets fills one cell per value. */
export function toTsv(
    rows: FinanceTransaction[],
    range: CellRange,
    includeHeader = false
): string {
    const columns = FINANCE_COLUMNS.slice(range.colStart, range.colEnd + 1);
    const lines = rows
        .slice(range.rowStart, range.rowEnd + 1)
        .map((t) => columns.map((c) => tsvCell(c.value(t))).join('\t'));
    if (includeHeader) {
        lines.unshift(columns.map((c) => c.header).join('\t'));
    }
    return lines.join('\n');
}

export function fullRange(rowCount: number): CellRange {
    return {
        rowStart: 0,
        rowEnd: rowCount - 1,
        colStart: 0,
        colEnd: FINANCE_COLUMNS.length - 1,
    };
}

const csvCell = (value: string) =>
    /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;

export function toCsv(rows: FinanceTransaction[]): string {
    return [
        FINANCE_COLUMNS.map((c) => csvCell(c.header)).join(','),
        ...rows.map((t) =>
            FINANCE_COLUMNS.map((c) => csvCell(c.value(t))).join(',')
        ),
    ].join('\r\n');
}
