import { googlePayMerchantId } from '@sol/ts/firebase/firebase-config';
import {
    applePay,
    type ApplePaySession,
    client,
    type Client,
    dataCollector,
    googlePayment,
} from 'braintree-web';

export interface WalletPayment {
    nonce: string;
    deviceData: string;
    type: string;
}

/** Takes the money for the total the sheet showed, and says if it worked. */
export type ChargeWallet = (
    payment: WalletPayment,
    total: number
) => Promise<boolean>;

export interface Wallet {
    /** Google draws its own button. Apple's is ours, drawn by the browser. */
    drawButton?: (onTap: () => void) => HTMLElement;
    /**
     * Must be called straight from a tap, or the browser refuses. Fails only
     * when the wallet does; closing the sheet is not a failure.
     */
    open: (total: number, charge: ChargeWallet) => Promise<void>;
}

const PAYEE = 'Mountain SOL School';
const APPLE_PAY_VERSION = 3;
const GOOGLE_SCRIPT = 'https://pay.google.com/gp/p/js/pay.js';

/** The wallet this device can pay with, if Braintree has it switched on. */
export async function findWallet(
    authorization: string
): Promise<Wallet | undefined> {
    const braintree = await client.create({ authorization });
    const { deviceData } = await dataCollector.create({
        client: braintree,
        kount: true,
    });
    return (
        (await findApplePay(braintree, deviceData)) ??
        (await findGooglePay(braintree, deviceData))
    );
}

async function findApplePay(
    braintree: Client,
    deviceData: string
): Promise<Wallet | undefined> {
    const Session = (window as { ApplePaySession?: typeof ApplePaySession })
        .ApplePaySession;
    if (
        !braintree.getConfiguration().gatewayConfiguration.applePayWeb ||
        // Asking on a page without https is an error.
        !window.isSecureContext ||
        !Session?.supportsVersion(APPLE_PAY_VERSION) ||
        !Session.canMakePayments()
    ) {
        return undefined;
    }
    const apple = await applePay.create({ client: braintree });

    return {
        open: (total, charge) =>
            new Promise((resolve, reject) => {
                const session = new Session(
                    APPLE_PAY_VERSION,
                    apple.createPaymentRequest({
                        total: { label: PAYEE, amount: total.toFixed(2) },
                    })
                );
                const close = () => {
                    try {
                        session.abort();
                    } catch {
                        // Apple closed it already, for taking too long.
                    }
                };
                session.onvalidatemerchant = async ({ validationURL }) => {
                    try {
                        session.completeMerchantValidation(
                            await apple.performValidation({
                                validationURL,
                                displayName: PAYEE,
                            })
                        );
                    } catch (error) {
                        close();
                        reject(error);
                    }
                };
                session.onpaymentauthorized = async ({ payment }) => {
                    try {
                        const { nonce, type } = await apple.tokenize({
                            token: payment.token,
                        });
                        const isPaid = await charge(
                            { nonce, deviceData, type },
                            total
                        );
                        if (isPaid) {
                            try {
                                session.completePayment(Session.STATUS_SUCCESS);
                            } catch {
                                // Closed already, but the payment went through.
                            }
                        } else {
                            // The page says why. Left open, the sheet would
                            // offer to pay again.
                            close();
                        }
                        resolve();
                    } catch (error) {
                        close();
                        reject(error);
                    }
                };
                session.oncancel = () => resolve();
                session.begin();
            }),
    };
}

async function findGooglePay(
    braintree: Client,
    deviceData: string
): Promise<Wallet | undefined> {
    const { androidPay, environment } =
        braintree.getConfiguration().gatewayConfiguration;
    const isLive = environment === 'production';
    // Google only takes real payments from a merchant it has approved.
    if (!androidPay || (isLive && !googlePayMerchantId)) return undefined;

    await loadGoogle();
    const payments = new google.payments.api.PaymentsClient({
        environment: isLive ? 'PRODUCTION' : 'TEST',
    });
    const googlePay = await googlePayment.create({
        client: braintree,
        googlePayVersion: 2,
        ...(googlePayMerchantId && { googleMerchantId: googlePayMerchantId }),
    });
    const requestFor = (total: number) =>
        googlePay.createPaymentDataRequest({
            transactionInfo: {
                currencyCode: 'USD',
                totalPriceStatus: 'FINAL',
                totalPrice: total.toFixed(2),
            },
        });
    const { allowedPaymentMethods } = requestFor(1);
    const { result } = await payments.isReadyToPay({
        apiVersion: 2,
        apiVersionMinor: 0,
        allowedPaymentMethods,
    });
    if (!result) return undefined;

    return {
        drawButton: (onTap) =>
            payments.createButton({
                onClick: onTap,
                allowedPaymentMethods,
                buttonType: 'pay',
                buttonColor: 'black',
                buttonSizeMode: 'fill',
                buttonRadius: 8,
            }),
        open: async (total, charge) => {
            let approved: google.payments.api.PaymentData;
            try {
                approved = await payments.loadPaymentData(requestFor(total));
            } catch (error) {
                const { statusCode } = error as { statusCode?: string };
                if (statusCode === 'CANCELED') return;
                throw error;
            }
            const { nonce, type } = await googlePay.parseResponse(approved);
            // Google's sheet has closed by now, so there's no result to show in
            // it, as there is in Apple's. The page says how it went.
            await charge({ nonce, deviceData, type }, total);
        },
    };
}

function loadGoogle(): Promise<void> {
    if ((window as { google?: { payments?: unknown } }).google?.payments)
        return Promise.resolve();
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = GOOGLE_SCRIPT;
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Google Pay did not load'));
        document.head.append(script);
    });
}
