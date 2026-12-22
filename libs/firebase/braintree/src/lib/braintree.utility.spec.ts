import { BraintreeGateway, Environment, Transaction } from 'braintree';
import { Braintree, paymentRefusal } from './braintree.utility';

jest.mock('braintree', () => ({
    ...jest.requireActual('braintree'),
    BraintreeGateway: jest.fn().mockImplementation(() => ({
        transaction: { sale: jest.fn().mockResolvedValue({ success: true }) },
    })),
}));

const secrets = {
    BRAINTREE_MERCHANT_ID: 'sandbox-merchant',
    BRAINTREE_PUBLIC_KEY: 'sandbox-public',
    BRAINTREE_PRIVATE_KEY: 'sandbox-private',
    BRAINTREE_MERCHANT_ID_PROD: 'prod-merchant',
    BRAINTREE_PUBLIC_KEY_PROD: 'prod-public',
    BRAINTREE_PRIVATE_KEY_PROD: 'prod-private',
    BRAINTREE_VENMO_PROFILE_ID: 'sandbox-venmo',
    BRAINTREE_VENMO_PROFILE_ID_PROD: 'prod-venmo',
};

const sale = {
    amount: 10,
    nonce: 'fake-valid-nonce',
    deviceData: '{}',
    customer: { email: 'payer@test.com' },
};

describe('Braintree gateway selection', () => {
    const originalEnv = process.env;

    beforeEach(() => {
        process.env = { ...originalEnv };
        delete process.env['FUNCTIONS_EMULATOR'];
        delete process.env['BRAINTREE_SANDBOX_IN_EMULATOR'];
        jest.mocked(BraintreeGateway).mockClear();
    });

    afterAll(() => {
        process.env = originalEnv;
    });

    it('mocks transactions in the emulator by default', async () => {
        process.env['FUNCTIONS_EMULATOR'] = 'true';
        const braintree = new Braintree(secrets, { BRAINTREE_ENV: 'DEV' });

        const result = await braintree.transact(sale);

        expect(BraintreeGateway).not.toHaveBeenCalled();
        expect(result.transaction.id).toBe('emulator-mock-txn');
    });

    it('uses the sandbox gateway in the emulator when opted in', () => {
        process.env['FUNCTIONS_EMULATOR'] = 'true';
        process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] = 'true';

        new Braintree(secrets, { BRAINTREE_ENV: 'DEV' });

        expect(BraintreeGateway).toHaveBeenCalledWith(
            expect.objectContaining({
                environment: Environment.Sandbox,
                merchantId: 'sandbox-merchant',
            })
        );
    });

    it('never uses production credentials from the emulator, even with BRAINTREE_ENV=PROD', () => {
        process.env['FUNCTIONS_EMULATOR'] = 'true';
        process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] = 'true';

        new Braintree(secrets, { BRAINTREE_ENV: 'PROD' });

        expect(BraintreeGateway).toHaveBeenCalledWith(
            expect.objectContaining({
                environment: Environment.Sandbox,
                merchantId: 'sandbox-merchant',
            })
        );
    });

    it('ignores the sandbox flag outside the emulator', () => {
        process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] = 'true';

        new Braintree(secrets, { BRAINTREE_ENV: 'PROD' });

        expect(BraintreeGateway).toHaveBeenCalledWith(
            expect.objectContaining({
                environment: Environment.Production,
                merchantId: 'prod-merchant',
            })
        );
    });
});

describe('paymentRefusal', () => {
    it('keeps only the reason, without the bank fields when it was never asked', () => {
        const transaction = {
            id: 'refused',
            amount: '10.00',
            customer: { email: 'payer@test.com' },
            status: 'gateway_rejected',
            gatewayRejectionReason: 'duplicate',
            processorResponseCode: '',
            processorResponseText: 'Unavailable',
        } as unknown as Transaction;

        expect(paymentRefusal(transaction)).toEqual({
            status: 'gateway_rejected',
            gatewayRejectionReason: 'duplicate',
        });
    });

    it('is undefined when validation failed and there is no transaction', () => {
        expect(paymentRefusal(undefined)).toBeUndefined();
    });
});
