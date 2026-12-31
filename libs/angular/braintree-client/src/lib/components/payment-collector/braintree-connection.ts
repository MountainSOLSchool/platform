import {
    client,
    type Client,
    dataCollector,
    vaultManager,
    type VaultManager,
    venmo,
} from 'braintree-web';

export interface PaymentDetails {
    cardType?: string;
    lastFour?: string;
    lastTwo?: string;
    bin?: string;
    expirationMonth?: string;
    expirationYear?: string;
    cardholderName?: string;
    /** Venmo's. */
    username?: string;
}

export interface PaymentMethod {
    nonce: string;
    type: string;
    details: PaymentDetails;
}

export interface Card extends PaymentMethod {
    canRemove: boolean;
}

export interface VenmoAccounts {
    /** Back from the Venmo app, on a page that had to load again. */
    returned: () => Promise<PaymentMethod | undefined>;
    /**
     * Must be called straight from a tap, or the browser blocks the window.
     * Gives nothing when they cancel.
     */
    ask: () => Promise<PaymentMethod | undefined>;
    close: () => void;
}

export interface BraintreeConnection {
    client: Client;
    deviceData: string;
    offersVenmo: boolean;
    savedCards: () => Promise<Array<Card>>;
    removeCard: (card: Card) => Promise<void>;
    openVenmo: () => Promise<VenmoAccounts>;
}

/** Braintree has these, but its types don't. */
type Vault = VaultManager & {
    deletePaymentMethod(nonce: string): Promise<void>;
};
const { isBrowserSupported } = venmo as unknown as {
    isBrowserSupported(options: object): boolean;
};

const CARD = 'CreditCard';
const LONGEST_WAIT_MS = 30_000;
const VENMO_CANCELLATIONS = [
    'VENMO_APP_CANCELED',
    'VENMO_CUSTOMER_CANCELED',
    'VENMO_DESKTOP_CANCELED',
    'VENMO_TOKENIZATION_CANCELED_BY_MERCHANT',
];

export const codeOf = (error: unknown): string =>
    (error as { code?: string } | undefined)?.code ?? '';

/** Braintree can wait a minute, or forever, for something that's blocked. */
export async function withinTime<T>(work: Promise<T>): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
        return await Promise.race([
            work,
            new Promise<never>((_, reject) => {
                timer = setTimeout(
                    () => reject(new Error('Braintree took too long')),
                    LONGEST_WAIT_MS
                );
            }),
        ]);
    } finally {
        clearTimeout(timer);
    }
}

export async function connect(
    authorization: string
): Promise<BraintreeConnection> {
    const braintree = await client.create({ authorization });
    const [{ deviceData }, vault] = await Promise.all([
        dataCollector.create({ client: braintree, kount: true }),
        vaultManager.create({ client: braintree }) as Promise<Vault>,
    ]);
    const venmoOptions = {
        client: braintree,
        allowNewBrowserTab: false,
        // Venmo can't come back to other browsers on a phone by itself.
        allowNonDefaultBrowsers: false,
        allowDesktopWebLogin: true,
        mobileWebFallBack: true,
        allowWebviews: true,
        // Without it, Braintree covers the page on a computer and then never
        // opens Venmo. Phones pay in the app and don't need it.
        ...(isComputer() && { paymentMethodUsage: 'single_use' as const }),
    };

    return {
        client: braintree,
        deviceData,
        offersVenmo:
            !!braintree.getConfiguration().gatewayConfiguration.payWithVenmo &&
            isBrowserSupported(venmoOptions),
        // Venmo accounts are left out: Venmo wants to be asked each time.
        savedCards: async () =>
            (await vault.fetchPaymentMethods({ defaultFirst: true }))
                .filter(({ type }) => type === CARD)
                .map((card) => ({
                    nonce: card.nonce,
                    type: card.type,
                    details: card.details as PaymentDetails,
                    canRemove: !(card as { hasSubscription?: boolean })
                        .hasSubscription,
                })),
        removeCard: ({ nonce }) => vault.deletePaymentMethod(nonce),
        openVenmo: async () => {
            const instance = await venmo.create(venmoOptions);
            const ask = async () => {
                try {
                    const { nonce, type, details } = await instance.tokenize();
                    return { nonce, type, details };
                } catch (error) {
                    if (VENMO_CANCELLATIONS.includes(codeOf(error)))
                        return undefined;
                    throw error;
                }
            };
            return {
                ask,
                returned: async () =>
                    instance.hasTokenizationResult() ? ask() : undefined,
                close: () => {
                    instance.teardown(() => undefined);
                },
            };
        },
    };
}

/** As Braintree decides it: an iPad says it's a Mac, but one with touch. */
function isComputer(): boolean {
    const { userAgent } = navigator;
    const isIpad = /mac/i.test(userAgent) && 'ontouchend' in document;
    return !/android|iphone|ipad|ipod/i.test(userAgent) && !isIpad;
}
