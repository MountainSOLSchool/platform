import type { FinanceTransaction } from '@sol/ts/firebase/api-types';
import {
    FINANCE_COLUMNS,
    fullRange,
    inRange,
    rangeBetween,
    toCsv,
    toTsv,
} from './finance-table';

const tx = (
    overrides: Partial<FinanceTransaction> = {}
): FinanceTransaction => ({
    id: 'payment/abc',
    source: 'payment',
    sourceLabel: 'Make Payment',
    date: new Date(2026, 11, 3, 9, 5).toISOString(),
    amount: 40,
    refundedAmount: 0,
    categoryId: 'outfitter',
    categoryName: 'Outfitter / merch (commission)',
    categoryOverridden: false,
    method: 'card',
    status: 'completed',
    braintreeStatus: 'settled',
    payerName: 'Pat Doe',
    payerEmail: 'pat@example.com',
    details: 'Daypack',
    transactionId: 'bt123',
    ...overrides,
});

const col = (key: string) => FINANCE_COLUMNS.findIndex((c) => c.key === key);

describe('finance table export', () => {
    it('normalizes a range drawn in any direction', () => {
        expect(rangeBetween({ row: 4, col: 1 }, { row: 2, col: 3 })).toEqual({
            rowStart: 2,
            rowEnd: 4,
            colStart: 1,
            colEnd: 3,
        });
        const r = rangeBetween({ row: 0, col: 0 }, { row: 1, col: 1 });
        expect(inRange(r, 1, 1)).toBe(true);
        expect(inRange(r, 2, 1)).toBe(false);
        expect(inRange(undefined, 0, 0)).toBe(false);
    });

    it('copies a rectangular selection as TSV with plain numbers and dates', () => {
        const rows = [tx(), tx({ amount: 12.5, payerName: 'Sam' })];
        const tsv = toTsv(rows, {
            rowStart: 0,
            rowEnd: 1,
            colStart: col('date'),
            colEnd: col('category'),
        });
        expect(tsv).toBe(
            '2026-12-03 09:05\t40.00\t\t40.00\tOutfitter / merch (commission)\n' +
                '2026-12-03 09:05\t12.50\t\t12.50\tOutfitter / merch (commission)'
        );
    });

    it('nets out refunds and counts uncollected payments as zero', () => {
        const net = (t: FinanceTransaction) =>
            toTsv([t], fullRange(1)).split('\t')[col('net')];
        expect(net(tx({ refundedAmount: 15 }))).toBe('25.00');
        expect(net(tx({ braintreeStatus: 'voided' }))).toBe('0.00');
        const missing = tx({ braintreeStatus: 'not_in_braintree' });
        expect(net(missing)).toBe('0.00');
        expect(toTsv([missing], fullRange(1)).split('\t')[col('status')]).toBe(
            'Not in Braintree'
        );
    });

    it('adds headers on request and flattens tabs and newlines', () => {
        const tsv = toTsv([tx({ details: 'a\tb\nc' })], fullRange(1), true);
        const [header, line] = tsv.split('\n');
        expect(header.split('\t')).toEqual(
            FINANCE_COLUMNS.map((c) => c.header)
        );
        expect(line.split('\t')[col('details')]).toBe('a b c');
        expect(line.split('\t')[col('status')]).toBe('settled');
    });

    it('quotes CSV values that need it', () => {
        const csv = toCsv([tx({ details: 'Pack, "large"' })]);
        expect(csv.split('\r\n')[1]).toContain('"Pack, ""large"""');
    });
});
