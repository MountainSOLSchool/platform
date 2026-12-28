import type { FinanceTransaction } from '@sol/ts/firebase/api-types';
import { FINANCE_COLUMNS } from './finance-table';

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

const valueOf = (key: string, t: FinanceTransaction) =>
    FINANCE_COLUMNS.find((c) => c.key === key)?.value(t);

describe('finance columns', () => {
    it('gives Sheets plain numbers and dates', () => {
        expect(valueOf('date', tx())).toBe('2026-12-03 09:05');
        expect(valueOf('amount', tx({ amount: 12.5 }))).toBe('12.50');
        expect(valueOf('refunded', tx())).toBe('');
        expect(valueOf('refunded', tx({ refundedAmount: 5 }))).toBe('5.00');
    });

    it('nets out refunds and counts uncollected payments as zero', () => {
        expect(valueOf('net', tx({ refundedAmount: 15 }))).toBe('25.00');
        expect(valueOf('net', tx({ braintreeStatus: 'voided' }))).toBe('0.00');
        const missing = tx({ braintreeStatus: 'not_in_braintree' });
        expect(valueOf('net', missing)).toBe('0.00');
        expect(valueOf('status', missing)).toBe('Not in Braintree');
        expect(valueOf('status', tx())).toBe('settled');
    });
});
