import { SemesterClass } from '../models/semester-class';
import { EnrollmentUtility } from './enrollment.utility';

const slidingScale = {
    id: 'sliding',
    cost: 150,
    paymentRange: { lowest: 100, highest: 200 },
} as SemesterClass;
const fixedPrice = { id: 'fixed', cost: 80 } as SemesterClass;

const apply = (theClass: SemesterClass, amount: unknown) =>
    EnrollmentUtility.applyUserCosts([theClass], {
        [theClass.id]: amount as number,
    });

describe('EnrollmentUtility.applyUserCosts', () => {
    it.each([0, -1, 99.99, 200.01, NaN, Infinity, '', '150', false, {}])(
        'refuses %p for a class priced from 100 to 200',
        (amount) => {
            expect(apply(slidingScale, amount)).toEqual({
                error: expect.any(String),
            });
        }
    );

    it.each([100, 150, 200])('charges a chosen amount of %p', (amount) => {
        expect(apply(slidingScale, amount)).toEqual([
            { ...slidingScale, cost: amount },
        ]);
    });

    it.each([undefined, null])('charges the usual price for %p', (amount) => {
        expect(apply(slidingScale, amount)).toEqual([slidingScale]);
    });

    it('never lets a family change a fixed price', () => {
        expect(apply(fixedPrice, 1)).toEqual({ error: expect.any(String) });
        expect(apply(fixedPrice, 0)).toEqual([fixedPrice]);
    });
});
