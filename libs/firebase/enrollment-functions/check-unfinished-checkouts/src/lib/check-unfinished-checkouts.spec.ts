import type { BraintreeSale } from '@sol/payments/braintree';
import { alertStaff } from './alert-staff';
import { checkCheckouts } from './check-unfinished-checkouts';
import {
    findUnfinishedCheckouts,
    type UnfinishedCheckout,
} from './find-unfinished-checkouts';

jest.mock('./alert-staff');
jest.mock('./find-unfinished-checkouts', () => ({
    ...jest.requireActual('./find-unfinished-checkouts'),
    findUnfinishedCheckouts: jest.fn(),
}));

const NEW: UnfinishedCheckout = {
    id: 'new',
    stoppedAt: 'payment',
    startedAt: new Date('2026-12-22T12:00:00Z'),
    total: 120,
    email: 'parent@test.com',
};
const CURRENT: UnfinishedCheckout = {
    ...NEW,
    id: 'current',
    recordedTransactionIds: new Set(['recorded']),
};
const SALE = {
    id: 'sale',
    status: 'settled',
    amount: 120,
    payerEmail: 'Parent@test.com',
} as BraintreeSale;

const findSaleByOrderId = jest.fn();
const getSalesInRange = jest.fn();
const check = async (...found: Array<UnfinishedCheckout>) => {
    jest.mocked(findUnfinishedCheckouts).mockResolvedValue(found);
    await checkCheckouts({ findSaleByOrderId, getSalesInRange });
};

describe('checkCheckouts', () => {
    beforeEach(() => {
        jest.resetAllMocks();
        findSaleByOrderId.mockResolvedValue(undefined);
        getSalesInRange.mockResolvedValue([]);
    });

    it('finds a new checkout by its order id', async () => {
        findSaleByOrderId.mockResolvedValue({ id: 'sale' });
        await check(NEW);
        expect(findSaleByOrderId).toHaveBeenCalledWith('new');
        expect(alertStaff).toHaveBeenCalledWith(NEW, 'sale');
    });

    it('finds a current checkout by email, amount and time', async () => {
        getSalesInRange.mockResolvedValue([SALE]);
        await check(CURRENT);
        expect(getSalesInRange).toHaveBeenCalledWith(
            CURRENT.startedAt,
            new Date('2026-12-22T12:15:00Z')
        );
        expect(alertStaff).toHaveBeenCalledWith(CURRENT, 'sale');
    });

    it.each([
        ['is already recorded', { id: 'recorded' }],
        ['was refused', { status: 'processor_declined' }],
        ['was cancelled', { status: 'voided' }],
        ['is another amount', { amount: 60 }],
        ['is another family', { payerEmail: 'other@test.com' }],
    ])('does not call it paid when the payment %s', async (_why, change) => {
        getSalesInRange.mockResolvedValue([{ ...SALE, ...change }]);
        await check(CURRENT);
        expect(alertStaff).toHaveBeenCalledWith(CURRENT, undefined);
    });

    it('does not look for a payment that was never due', async () => {
        const free = { ...CURRENT, total: 0 };
        const classes = { ...CURRENT, stoppedAt: 'classes' as const };
        await check(free, classes);
        expect(getSalesInRange).not.toHaveBeenCalled();
        expect(alertStaff).toHaveBeenCalledTimes(2);
    });

    it('says nothing about one it could not look up, and checks the rest', async () => {
        findSaleByOrderId.mockRejectedValue(new Error('Braintree is down'));
        await expect(check(NEW, CURRENT)).rejects.toThrow('not checked');
        expect(jest.mocked(alertStaff).mock.calls).toEqual([
            [CURRENT, undefined],
        ]);
    });
});
