import {
    Customer,
    BraintreeGateway,
    Environment,
    Transaction,
    TransactionRequest,
    ValidationErrorsCollection,
} from 'braintree';
import { PreparedTransaction } from '@sol/payments/transactions';
import type { PaymentMethod, PaymentRefusal } from '@sol/payments/domain';
import { UserRecord } from 'firebase-admin/auth';

export interface BraintreeTransactionStatus {
    status: string;
    refundedAmount: number;
    method: PaymentMethod | 'unknown';
    payerName: string;
    payerEmail: string;
}

/** A sale found by date range, with what's needed to show it on its own. */
export interface BraintreeSale extends BraintreeTransactionStatus {
    id: string;
    /** ISO timestamp. */
    createdAt: string;
    amount: number;
    customFields: Record<string, string>;
    orderId: string;
}

/** Braintree statuses that mean money came in (or is on its way). */
export const MONEY_IN_STATUSES: ReadonlySet<string> = new Set([
    'authorized',
    'submitted_for_settlement',
    'settlement_pending',
    'settling',
    'settled',
]);

/** By Braintree's name for each, where Google Pay is still "Android". */
const METHODS: Partial<Record<string, PaymentMethod>> = {
    credit_card: 'card',
    venmo_account: 'venmo',
    apple_pay_card: 'apple_pay',
    android_pay_card: 'google_pay',
};

const fullName = (p?: { firstName?: string; lastName?: string }) =>
    [p?.firstName, p?.lastName].filter(Boolean).join(' ').trim();

/**
 * Why a sale was refused, to save on the failed record. Gateway rejections and
 * processor declines carry no validation errors, only the refused transaction.
 * Undefined when validation failed, since then there is no transaction.
 */
export function paymentRefusal(
    transaction: Transaction | undefined
): PaymentRefusal | undefined {
    if (!transaction) {
        return undefined;
    }
    const {
        status,
        gatewayRejectionReason,
        processorResponseCode,
        processorResponseText,
    } = transaction;
    return {
        status,
        ...(gatewayRejectionReason ? { gatewayRejectionReason } : {}),
        // With no code the bank was never asked, and the text is "Unavailable".
        ...(processorResponseCode
            ? { processorResponseCode, processorResponseText }
            : {}),
    };
}

type SaleResult = {
    success: boolean;
    transaction: Transaction;
    errors: ValidationErrorsCollection | undefined;
};

const emulatorRefusal = (refusal: PaymentRefusal) =>
    ({
        success: false,
        transaction: { id: 'emulator-mock-refused-txn', ...refusal },
        errors: { deepErrors: () => [] },
    }) as unknown as SaleResult;

export class Braintree {
    private readonly venmoProfileId: string;
    private readonly isEmulator: boolean;

    constructor(
        private readonly secrets: Record<
            (typeof Braintree.SECRET_NAMES)[number],
            string
        >,
        private readonly strings: Record<
            (typeof Braintree.STRING_NAMES)[number],
            string
        >
    ) {
        const inEmulator = process.env['FUNCTIONS_EMULATOR'] === 'true';
        // Opt-in for the sandbox integration tier: the emulator then talks to
        // the real Braintree sandbox instead of returning mocks. Never PROD.
        const sandboxInEmulator =
            inEmulator &&
            process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] === 'true';
        this.isEmulator = inEmulator && !sandboxInEmulator;
        if (this.isEmulator) {
            this.gateway = undefined as unknown as BraintreeGateway;
            this.venmoProfileId = '';
            return;
        }
        const isProd =
            !sandboxInEmulator && this.strings.BRAINTREE_ENV === 'PROD';
        const envSuffix = isProd ? '_PROD' : '';
        this.gateway = new BraintreeGateway({
            environment: isProd ? Environment.Production : Environment.Sandbox,
            merchantId: secrets[`BRAINTREE_MERCHANT_ID${envSuffix}`],
            publicKey: secrets[`BRAINTREE_PUBLIC_KEY${envSuffix}`],
            privateKey: secrets[`BRAINTREE_PRIVATE_KEY${envSuffix}`],
        });
        this.venmoProfileId = secrets[`BRAINTREE_VENMO_PROFILE_ID${envSuffix}`];
    }

    static SECRET_NAMES = [
        'BRAINTREE_MERCHANT_ID',
        'BRAINTREE_PUBLIC_KEY',
        'BRAINTREE_PRIVATE_KEY',
        'BRAINTREE_MERCHANT_ID_PROD',
        'BRAINTREE_PUBLIC_KEY_PROD',
        'BRAINTREE_PRIVATE_KEY_PROD',
        'BRAINTREE_VENMO_PROFILE_ID',
        'BRAINTREE_VENMO_PROFILE_ID_PROD',
    ] as const;

    static STRING_NAMES = ['BRAINTREE_ENV'] as const;

    private gateway: BraintreeGateway;

    private static readonly EMULATOR_MOCK_TRANSACTION = {
        success: true,
        transaction: { id: 'emulator-mock-txn' },
        errors: undefined,
    } as unknown as SaleResult;

    /** Refusals for Braintree's own test nonces, by how the nonce starts. */
    private static readonly EMULATOR_REFUSALS: Record<string, SaleResult> = {
        'fake-gateway-rejected-fraud': emulatorRefusal({
            status: 'gateway_rejected',
            gatewayRejectionReason: 'fraud',
        }),
        'fake-processor-declined': emulatorRefusal({
            status: 'processor_declined',
            processorResponseCode: '2000',
            processorResponseText: 'Do Not Honor',
        }),
    };

    private static emulatorSale(nonce: string): SaleResult {
        const [, refusal] =
            Object.entries(Braintree.EMULATOR_REFUSALS).find(([start]) =>
                nonce.startsWith(start)
            ) ?? [];
        return refusal ?? Braintree.EMULATOR_MOCK_TRANSACTION;
    }

    public async getClientToken(user: Pick<UserRecord, 'uid' | 'email'>) {
        if (this.isEmulator) {
            return 'emulator-mock-client-token';
        }
        let customer: Customer | undefined;
        try {
            customer = await this.gateway.customer.find(user.uid);
        } catch (e) {
            console.error(e);
        }
        if (!customer) {
            const { customer: created } = await this.gateway.customer.create({
                id: user.uid,
                email: user.email,
            });
            customer = created;
        }
        const response = await this.gateway.clientToken.generate({
            customerId: customer.id,
        });
        return response.clientToken;
    }

    public async transact(transaction: PreparedTransaction) {
        if (this.isEmulator) {
            return Braintree.emulatorSale(transaction.nonce);
        }
        return await this.gateway.transaction.sale({
            amount: transaction.amount.toFixed(2),
            paymentMethodNonce: transaction.nonce,
            options: {
                submitForSettlement: true,
            },
            customer: transaction.customer,
            deviceData: transaction.deviceData,
            orderId: transaction.orderId,
            customFields: transaction.customFields,
        });
    }

    public async transactWithVenmo(
        transaction: Omit<PreparedTransaction, 'customer'>
    ) {
        if (this.isEmulator) {
            return Braintree.emulatorSale(transaction.nonce);
        }
        const transactionRequest: TransactionRequest = {
            amount: transaction.amount.toFixed(2),
            paymentMethodNonce: transaction.nonce,
            options: {
                submitForSettlement: true,
                venmo: {
                    profileId: this.venmoProfileId,
                },
            },
            deviceData: transaction.deviceData,
            orderId: transaction.orderId,
            customFields: transaction.customFields,
        };

        return await this.gateway.transaction.sale(transactionRequest);
    }

    public async refund(transactionId: string, amount?: number) {
        if (this.isEmulator) {
            return Braintree.EMULATOR_MOCK_TRANSACTION;
        }
        if (amount !== undefined) {
            return await this.gateway.transaction.refund(
                transactionId,
                amount.toFixed(2)
            );
        }
        const voidResult = await this.gateway.transaction.void(transactionId);
        if (voidResult.success) {
            return voidResult;
        }
        return await this.gateway.transaction.refund(transactionId);
    }

    /** A payment that went through, by the order id it was made with. */
    public async findSaleByOrderId(
        orderId: string
    ): Promise<{ id: string } | undefined> {
        if (this.isEmulator) {
            return undefined;
        }
        const sales = await this.search((search) => {
            search.orderId().is(orderId);
            search.type().is('sale');
        });
        return sales.find(({ status }) => MONEY_IN_STATUSES.has(status));
    }

    /**
     * Looks up sale status and total refunded for each transaction id. Returns
     * an empty map in the emulator, where no real transactions exist.
     */
    public async getTransactionStatuses(
        ids: string[]
    ): Promise<Map<string, BraintreeTransactionStatus>> {
        if (this.isEmulator || ids.length === 0) {
            return new Map();
        }
        const sales = await this.withRefunds(await this.searchByIds(ids));
        return new Map(sales.map((sale) => [sale.id, sale]));
    }

    /** Every sale created in the range, whether or not the portal recorded it. */
    public async getSalesInRange(
        from: Date,
        to: Date
    ): Promise<BraintreeSale[]> {
        if (this.isEmulator) {
            return [];
        }
        return this.withRefunds(
            await this.search((search) => {
                search.createdAt().between(from, to);
                search.type().is('sale');
            })
        );
    }

    private async withRefunds(sales: Transaction[]): Promise<BraintreeSale[]> {
        const result = sales.map((sale): BraintreeSale => ({
            id: sale.id,
            // The SDK parses dates despite its `string` typing; normalize to ISO.
            createdAt: new Date(sale.createdAt).toISOString(),
            amount: Number(sale.amount),
            customFields: sale.customFields ?? {},
            orderId: sale.orderId ?? '',
            status: sale.status,
            refundedAmount: 0,
            method: METHODS[sale.paymentInstrumentType] ?? 'unknown',
            payerName:
                fullName(sale.customer) ||
                fullName(sale.billing) ||
                sale.creditCard?.cardholderName ||
                sale.applePayCard?.cardholderName ||
                (sale.venmoAccount?.username
                    ? `@${sale.venmoAccount.username}`
                    : ''),
            payerEmail: sale.customer?.email ?? '',
        }));
        const byId = new Map(result.map((sale) => [sale.id, sale]));
        const refunds = await this.searchByIds(
            sales.flatMap((sale) => sale.refundIds ?? [])
        );
        const countedRefundStatuses = new Set([
            'settled',
            'settling',
            'submitted_for_settlement',
        ]);
        for (const refund of refunds) {
            const entry = refund.refundedTransactionId
                ? byId.get(refund.refundedTransactionId)
                : undefined;
            if (entry && countedRefundStatuses.has(refund.status)) {
                entry.refundedAmount += Number(refund.amount);
            }
        }
        return result;
    }

    private async searchByIds(ids: string[]): Promise<Transaction[]> {
        const found: Transaction[] = [];
        const chunkSize = 500;
        for (let i = 0; i < ids.length; i += chunkSize) {
            const chunk = ids.slice(i, i + chunkSize);
            found.push(
                ...(await this.search((search) => search.ids().in(chunk)))
            );
        }
        return found;
    }

    private search(
        query: Parameters<BraintreeGateway['transaction']['search']>[0]
    ): Promise<Transaction[]> {
        return new Promise((resolve, reject) => {
            const found: Transaction[] = [];
            const stream = this.gateway.transaction.search(query);
            stream.on('data', (t: Transaction) => found.push(t));
            stream.on('end', () => resolve(found));
            stream.on('error', reject);
        });
    }

    public async getAnonymousClientToken() {
        if (this.isEmulator) {
            return 'emulator-mock-anonymous-client-token';
        }
        const response = await this.gateway.clientToken.generate({});
        return response.clientToken;
    }
}
