import { AmountBeforeDateDiscount } from './amount-before-date';

describe('AmountBeforeDateDiscount', () => {
    // Saved by the date picker: midnight at school as Friday, Jan 8 begins.
    const discount = new AmountBeforeDateDiscount({
        code: 'EARLY',
        active: true,
        amount: 10,
        date: { _seconds: Date.parse('2027-01-08T05:00:00Z') / 1000 },
    } as unknown as AmountBeforeDateDiscount);

    afterEach(() => jest.useRealTimers());

    it.each([
        ['Friday morning', '2027-01-08T14:00:00Z', 10],
        ['late Friday night', '2027-01-09T04:59:00Z', 10],
        ['Saturday', '2027-01-09T05:00:00Z', 0],
    ])('expiring Friday, on %s', (_, now, amount) => {
        jest.useFakeTimers({ now: Date.parse(now) });
        expect(discount.apply(100)).toEqual({ updated: 100 - amount, amount });
    });
});
