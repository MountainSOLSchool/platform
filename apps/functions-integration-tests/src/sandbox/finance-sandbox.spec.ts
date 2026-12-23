import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';
import { SystemPaymentCategory } from '@sol/payments/domain';
import type {
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
} from '@sol/ts/firebase/api-types';
import {
    describeSandbox,
    NONCES,
    RUN_TAG,
    saleAmount,
    sandboxGateway,
} from './sandbox-env';

/**
 * Sales made straight in Braintree (older ones, or any the portal never
 * recorded) show on the Finance page as "Braintree only" rows (#378).
 */

const BRAINTREE_ONLY_AMOUNT = saleAmount(120);
const RECORDED_AMOUNT = saleAmount(150);

async function sandboxSale(
    amount: number,
    purpose: string,
    note: string
): Promise<string> {
    const result = await sandboxGateway().transaction.sale({
        amount: amount.toFixed(2),
        paymentMethodNonce: NONCES.card,
        customFields: { purpose, note },
        options: { submitForSettlement: true },
    });
    if (!result.success) {
        throw new Error(`Sandbox sale failed: ${result.message}`);
    }
    return result.transaction.id;
}

describeSandbox('Braintree sandbox: Finance page backfill', () => {
    let financeUser: TestUser;
    let braintreeOnlyId: string;
    let recordedElsewhereId: string;

    const range = (): GetFinanceTransactionsRequest => ({
        from: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        to: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
    });

    const load = () =>
        callFunction<
            GetFinanceTransactionsRequest,
            GetFinanceTransactionsResponse
        >({
            functionName: 'getFinanceTransactions',
            data: range(),
            idToken: financeUser.idToken,
        });

    /** Braintree's search index can lag a new sale by a few seconds. */
    async function loadUntilFound(id: string): Promise<FinanceTransaction[]> {
        for (let attempt = 0; attempt < 15; attempt++) {
            const rows = (await load()).data?.transactions ?? [];
            if (rows.some((r) => r.transactionId === id)) {
                return rows;
            }
            await new Promise((r) => setTimeout(r, 2000));
        }
        throw new Error(`Sale ${id} never appeared on the Finance page`);
    }

    beforeAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        financeUser = await createTestUser(
            'sandbox-treasurer@example.com',
            'Treasurer!1'
        );
        await setFirestoreDoc('finance_users', financeUser.uid, {
            userId: financeUser.uid,
        });

        braintreeOnlyId = await sandboxSale(
            BRAINTREE_ONLY_AMOUNT,
            'charitable_donation',
            RUN_TAG
        );
        // Recorded by the portal, but dated outside the range searched.
        recordedElsewhereId = await sandboxSale(
            RECORDED_AMOUNT,
            SystemPaymentCategory.Donation,
            `${RUN_TAG}-recorded`
        );
        await setFirestoreDoc('payments', `${RUN_TAG}-recorded`, {
            amount: RECORDED_AMOUNT,
            paymentMethod: 'card',
            paymentType: 'donation',
            status: 'completed',
            timestamp: new FirestoreTimestamp(new Date('2025-01-15T12:00:00Z')),
            source: 'donation_page',
            transactionId: recordedElsewhereId,
        });
    });

    it('shows a sale only Braintree knows about, categorized from its legacy purpose', async () => {
        const rows = await loadUntilFound(braintreeOnlyId);
        const row = rows.find((r) => r.id === `braintree/${braintreeOnlyId}`);
        expect(row).toMatchObject({
            source: 'braintree',
            sourceLabel: 'Braintree only',
            categoryId: SystemPaymentCategory.Donation,
            categoryName: 'Donation',
            method: 'card',
            braintreeStatus: 'submitted_for_settlement',
            details: RUN_TAG,
            transactionId: braintreeOnlyId,
        });
    });

    it('leaves out sales the portal recorded under another date', async () => {
        // Both sales were made together, so once one is searchable so is the other.
        const rows = await loadUntilFound(braintreeOnlyId);
        expect(rows.some((r) => r.transactionId === recordedElsewhereId)).toBe(
            false
        );
    });

    it('lets a finance user re-categorize a Braintree-only row', async () => {
        const id = `braintree/${braintreeOnlyId}`;
        const set = await callFunction({
            functionName: 'setTransactionCategory',
            data: { id, categoryId: 'outfitter' },
            idToken: financeUser.idToken,
        });
        expect(set.status).toBe(200);

        const row = (await loadUntilFound(braintreeOnlyId)).find(
            (r) => r.id === id
        );
        expect(row?.categoryId).toBe('outfitter');
        expect(row?.categoryOverridden).toBe(true);
    });
});
