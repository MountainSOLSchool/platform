import type { Braintree } from '@sol/payments/braintree';
import {
    CheckoutRepository,
    ClassesUnavailableError,
} from './checkout.repository';
import { Till } from './till';

jest.mock('./checkout.repository', () => ({
    ClassesUnavailableError: class extends Error {
        constructor(readonly classes: unknown) {
            super();
        }
    },
    CheckoutRepository: {
        complete: jest.fn(),
        getEnrolled: jest.fn(),
        refuse: jest.fn(),
        forget: jest.fn(),
    },
}));

const repository = jest.mocked(CheckoutRepository);
const enrolled = { total: 100, email: 'robin@test.com' };
const card = { nonce: 'nonce', deviceData: '{}' };

/** What happens when something goes wrong with money already taken. */
describe('Till', () => {
    const braintree = {
        transact: jest.fn(),
        refund: jest.fn(),
        findSaleByOrderId: jest.fn(),
    };
    const till = new Till(
        { uid: 'parent' },
        [],
        braintree as unknown as Braintree
    );
    const charge = () => till.charge('checkout-1', 100, 'robin@test.com', card);

    beforeEach(() => {
        jest.resetAllMocks();
        jest.spyOn(console, 'error').mockImplementation(() => undefined);
        braintree.transact.mockResolvedValue({
            success: true,
            transaction: { id: 'txn' },
        });
        braintree.refund.mockResolvedValue({ success: true });
        repository.complete.mockResolvedValue(enrolled);
    });

    it('charges once, with an id we can find it by, then saves', async () => {
        expect(await charge()).toEqual({ enrolled });
        expect(braintree.transact).toHaveBeenCalledTimes(1);
        expect(braintree.transact).toHaveBeenCalledWith(
            expect.objectContaining({ amount: 100, orderId: 'checkout-1' })
        );
        expect(repository.complete).toHaveBeenCalledWith(
            'parent',
            [],
            'checkout-1',
            'txn'
        );
        expect(braintree.refund).not.toHaveBeenCalled();
    });

    it('saves nothing when the card is declined, and lets them try again', async () => {
        const refusal = {
            status: 'gateway_rejected',
            gatewayRejectionReason: 'fraud',
        };
        braintree.transact.mockResolvedValue({
            success: false,
            transaction: { id: 'txn', ...refusal },
        });
        const answer = { refused: { reason: 'declined' } };
        expect(await charge()).toEqual(answer);
        expect(repository.complete).not.toHaveBeenCalled();
        expect(repository.refuse).toHaveBeenCalledWith(
            'parent',
            'checkout-1',
            answer,
            refusal
        );
    });

    it("keeps the family's place when Braintree doesn't answer", async () => {
        braintree.transact.mockRejectedValue(new Error('timeout'));
        expect(await charge()).toEqual({ refused: { reason: 'unsure' } });
        expect(repository.refuse).not.toHaveBeenCalled();
    });

    it('cancels the whole charge when a class filled up meanwhile', async () => {
        const classes = [{ id: 'creek', isClosed: false, spotsLeft: 0 }];
        repository.complete.mockRejectedValue(
            new ClassesUnavailableError(classes)
        );
        expect(await charge()).toEqual({
            refused: { reason: 'classesUnavailable', classes },
        });
        expect(braintree.refund).toHaveBeenCalledWith('txn');
    });

    it('cancels the charge when saving fails', async () => {
        repository.complete.mockRejectedValue(new Error('database'));
        expect(await charge()).toEqual({ refused: { reason: 'cancelled' } });
        expect(braintree.refund).toHaveBeenCalledWith('txn');
    });

    it("doesn't cancel when saving worked but its answer was lost", async () => {
        repository.complete.mockRejectedValue(new Error('timeout'));
        repository.getEnrolled.mockResolvedValue(enrolled);
        expect(await charge()).toEqual({ enrolled });
        expect(braintree.refund).not.toHaveBeenCalled();
    });

    it.each([
        ['is refused', () => Promise.resolve({ success: false })],
        ['fails', () => Promise.reject(new Error('timeout'))],
    ])('never says it was cancelled when cancelling %s', async (_, refund) => {
        repository.complete.mockRejectedValue(new Error('database'));
        braintree.refund.mockImplementation(refund);
        expect(await charge()).toEqual({ refused: { reason: 'unsure' } });
        expect(repository.refuse).not.toHaveBeenCalled();
        expect(console.error).toHaveBeenCalledWith(
            expect.stringContaining('PAID BUT NOT ENROLLED')
        );
    });

    describe('finishing an earlier checkout we lost track of', () => {
        it('enrolls without charging again when it was paid', async () => {
            braintree.findSaleByOrderId.mockResolvedValue({ id: 'earlier' });
            expect(await till.settle('checkout-0')).toEqual({ enrolled });
            expect(repository.complete).toHaveBeenCalledWith(
                'parent',
                [],
                'checkout-0',
                'earlier'
            );
            expect(braintree.transact).not.toHaveBeenCalled();
        });

        it("forgets it when it wasn't", async () => {
            braintree.findSaleByOrderId.mockResolvedValue(undefined);
            expect(await till.settle('checkout-0')).toBeUndefined();
            expect(repository.forget).toHaveBeenCalledWith(
                'parent',
                'checkout-0'
            );
        });
    });
});
