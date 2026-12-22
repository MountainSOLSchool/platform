import { splitRefunds } from './split-refunds';

const row = (id: string, amount: number, recordedRefund?: number) => ({
    id,
    transactionId: 'txn',
    amount,
    recordedRefund,
});
const split = (rows: Array<ReturnType<typeof row>>, refundedAmount: number) =>
    Object.fromEntries(
        splitRefunds(rows, new Map([['txn', { refundedAmount }]]))
    );

describe('splitRefunds', () => {
    it("trusts Braintree when a payment isn't shared", () => {
        expect(split([row('a', 100, 20)], 35)).toEqual({ a: 35 });
    });

    it('gives a refund to the child it was for', () => {
        expect(split([row('a', 100), row('b', 80, 80)], 80)).toEqual({
            a: 0,
            b: 80,
        });
    });

    it('spreads refunds made in Braintree, never more than was paid', () => {
        expect(split([row('a', 33.33, 10), row('b', 80)], 100)).toEqual({
            a: 33.33,
            b: 66.67,
        });
    });

    it('shows our refund before Braintree lists it', () => {
        expect(split([row('a', 100), row('b', 80, 80)], 0)).toEqual({
            a: 0,
            b: 80,
        });
    });
});
