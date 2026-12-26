import { applePay, client, dataCollector, googlePayment } from 'braintree-web';
import { findWallet } from './wallets';

jest.mock('@sol/ts/firebase/firebase-config', () => ({
    googlePayMerchantId: '',
}));
jest.mock('braintree-web', () => ({
    applePay: { create: jest.fn() },
    client: { create: jest.fn() },
    dataCollector: { create: jest.fn() },
    googlePayment: { create: jest.fn() },
}));

class FakeSession {
    static readonly STATUS_SUCCESS = 0;
    static last: FakeSession;
    static supportsVersion = () => true;
    static canMakePayments = jest.fn(() => true);
    onvalidatemerchant!: (event: object) => Promise<void>;
    onpaymentauthorized!: (event: object) => Promise<void>;
    oncancel!: () => void;
    readonly begin = jest.fn();
    readonly abort = jest.fn();
    readonly completePayment = jest.fn();
    readonly completeMerchantValidation = jest.fn();

    constructor(
        readonly version: number,
        readonly request: object
    ) {
        FakeSession.last = this;
    }
}

const APPROVED = { payment: { token: 'apple-token' } };
const page = window as unknown as Record<string, unknown>;
const turnOn = (settings: object) =>
    jest.mocked(client.create).mockResolvedValue({
        getConfiguration: () => ({ gatewayConfiguration: settings }),
    } as never);

describe('findWallet', () => {
    const tokenize = jest.fn();
    const performValidation = jest.fn();
    const loadPaymentData = jest.fn();
    const isReadyToPay = jest.fn();
    const PaymentsClient = jest.fn(() => ({ loadPaymentData, isReadyToPay }));

    beforeEach(() => {
        jest.resetAllMocks();
        page['isSecureContext'] = true;
        page['ApplePaySession'] = FakeSession;
        FakeSession.canMakePayments.mockReturnValue(true);
        PaymentsClient.mockReturnValue({ loadPaymentData, isReadyToPay });
        page['google'] = { payments: { api: { PaymentsClient } } };
        turnOn({ applePayWeb: {}, androidPay: {}, environment: 'sandbox' });
        jest.mocked(dataCollector.create).mockResolvedValue({
            deviceData: 'device',
        } as never);
        jest.mocked(applePay.create).mockResolvedValue({
            createPaymentRequest: (request: object) => request,
            performValidation,
            tokenize,
        } as never);
        jest.mocked(googlePayment.create).mockResolvedValue({
            createPaymentDataRequest: (request: object) => ({
                ...request,
                allowedPaymentMethods: [],
            }),
            parseResponse: async () => ({
                nonce: 'google',
                type: 'AndroidPayCard',
            }),
        } as never);
        tokenize.mockResolvedValue({ nonce: 'apple', type: 'ApplePayCard' });
        isReadyToPay.mockResolvedValue({ result: true });
    });

    describe('Apple Pay', () => {
        const openSheet = async (charge: jest.Mock) => {
            const wallet = await findWallet('token');
            const closed = wallet!.open(12.5, charge);
            return { closed, session: FakeSession.last };
        };

        it('opens in the same tap, with the total', async () => {
            const { session } = await openSheet(jest.fn());
            expect(session.begin).toHaveBeenCalled();
            expect(session.request).toEqual({
                total: { label: 'Mountain SOL School', amount: '12.50' },
            });
        });

        it("doesn't say it's paid until it is", async () => {
            let finish!: (isPaid: boolean) => void;
            const charge = jest.fn(
                () => new Promise<boolean>((resolve) => (finish = resolve))
            );
            const { closed, session } = await openSheet(charge);
            const authorized = session.onpaymentauthorized(APPROVED);
            await new Promise((resolve) => setTimeout(resolve));
            expect(charge).toHaveBeenCalledWith(
                { nonce: 'apple', deviceData: 'device', type: 'ApplePayCard' },
                12.5
            );
            expect(session.completePayment).not.toHaveBeenCalled();
            finish(true);
            await authorized;
            await closed;
            expect(session.completePayment).toHaveBeenCalledWith(0);
        });

        it('closes when refused, so the sheet never offers to pay again', async () => {
            const { closed, session } = await openSheet(
                jest.fn().mockResolvedValue(false)
            );
            await session.onpaymentauthorized(APPROVED);
            await closed;
            expect(session.abort).toHaveBeenCalled();
            expect(session.completePayment).not.toHaveBeenCalled();
        });

        it('still counts as paid when Apple closed the sheet first', async () => {
            const { closed, session } = await openSheet(
                jest.fn().mockResolvedValue(true)
            );
            session.completePayment.mockImplementation(() => {
                throw new Error('InvalidAccessError');
            });
            await session.onpaymentauthorized(APPROVED);
            await expect(closed).resolves.toBeUndefined();
        });

        it('fails without charging when Apple turns the site down', async () => {
            const charge = jest.fn();
            const { closed, session } = await openSheet(charge);
            performValidation.mockRejectedValue(new Error('not registered'));
            const failed = expect(closed).rejects.toThrow('not registered');
            await session.onvalidatemerchant({ validationURL: 'apple' });
            await failed;
            expect(session.abort).toHaveBeenCalled();
            expect(charge).not.toHaveBeenCalled();
        });

        it('is not a failure to close the sheet', async () => {
            const { closed, session } = await openSheet(jest.fn());
            session.oncancel();
            await expect(closed).resolves.toBeUndefined();
        });
    });

    describe('Google Pay', () => {
        beforeEach(() => delete page['ApplePaySession']);

        it('charges the total it showed', async () => {
            const charge = jest.fn().mockResolvedValue(true);
            const wallet = await findWallet('token');
            loadPaymentData.mockResolvedValue({});
            await wallet!.open(12.5, charge);
            expect(loadPaymentData).toHaveBeenCalledWith(
                expect.objectContaining({
                    transactionInfo: expect.objectContaining({
                        totalPrice: '12.50',
                    }),
                })
            );
            expect(charge).toHaveBeenCalledWith(
                {
                    nonce: 'google',
                    deviceData: 'device',
                    type: 'AndroidPayCard',
                },
                12.5
            );
        });

        it('is not a failure to close the sheet', async () => {
            const charge = jest.fn();
            const wallet = await findWallet('token');
            loadPaymentData.mockRejectedValue({ statusCode: 'CANCELED' });
            await wallet!.open(12.5, charge);
            expect(charge).not.toHaveBeenCalled();
        });

        it("isn't offered live before Google approves us", async () => {
            turnOn({ androidPay: {}, environment: 'production' });
            expect(await findWallet('token')).toBeUndefined();
        });
    });

    it('offers nothing while both are off in Braintree', async () => {
        turnOn({ environment: 'production' });
        expect(await findWallet('token')).toBeUndefined();
    });
});
