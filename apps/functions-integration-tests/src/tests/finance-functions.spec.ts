import {
    createTestUser,
    clearAuthEmulator,
    clearFirestoreEmulator,
    setFirestoreDoc,
    callFunction,
    FirestoreTimestamp,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER, NON_ADMIN_USER } from '../fixtures';
import type {
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
} from '@sol/ts/firebase/api-types';

const inRange = new Date('2026-11-15T15:00:00Z');
const outOfRange = new Date('2026-09-01T15:00:00Z');
const range: GetFinanceTransactionsRequest = {
    from: '2026-11-01T00:00:00.000Z',
    to: '2026-11-30T23:59:59.999Z',
};

describe('Finance Functions', () => {
    let adminUser: TestUser;
    let financeUser: TestUser;
    let adminOnlyUser: TestUser;
    let otherUser: TestUser;

    beforeAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();

        adminUser = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        otherUser = await createTestUser(
            NON_ADMIN_USER.email,
            NON_ADMIN_USER.password
        );
        financeUser = await createTestUser(
            'treasurer@example.com',
            'Treasurer!1'
        );
        await setFirestoreDoc('admins', adminUser.uid, {
            userId: adminUser.uid,
        });
        await setFirestoreDoc('finance_users', financeUser.uid, {
            userId: financeUser.uid,
        });
        // Admin and finance user: most tests load as this user.
        await setFirestoreDoc('finance_users', adminUser.uid, {
            userId: adminUser.uid,
        });
        adminOnlyUser = await createTestUser(
            'admin-only@example.com',
            'AdminOnly!1'
        );
        await setFirestoreDoc('admins', adminOnlyUser.uid, {
            userId: adminOnlyUser.uid,
        });

        const ts = (d: Date) => new FirestoreTimestamp(d);
        await setFirestoreDoc('payments', 'outfitter1', {
            amount: 40,
            paymentMethod: 'card',
            paymentType: 'service_payment',
            status: 'completed',
            timestamp: ts(inRange),
            payerName: 'Pat',
            payerEmail: 'pat@example.com',
            purpose: 'Daypack',
            categoryId: 'outfitter',
            categoryName: 'Outfitter / merch (commission)',
            source: 'payment_page',
            transactionId: 'bt-1',
        });
        await setFirestoreDoc('payments', 'legacyService', {
            amount: 100,
            paymentMethod: 'card',
            paymentType: 'service_payment',
            status: 'completed',
            timestamp: ts(inRange),
            payerName: 'Old',
            payerEmail: 'old@example.com',
            purpose: 'First aid for ABC Co',
            source: 'payment_page',
            transactionId: 'bt-2',
        });
        await setFirestoreDoc('payments', 'failed', {
            amount: 5,
            paymentMethod: 'card',
            paymentType: 'donation',
            status: 'failed',
            timestamp: ts(inRange),
            payerName: 'X',
            payerEmail: 'x@example.com',
        });
        await setFirestoreDoc('payments', 'old', {
            amount: 7,
            paymentMethod: 'card',
            paymentType: 'donation',
            status: 'completed',
            timestamp: ts(outOfRange),
            payerName: 'Y',
            payerEmail: 'y@example.com',
            transactionId: 'bt-3',
        });
        await setFirestoreDoc('donations', 'venmo1', {
            amount: 20,
            paymentMethod: 'venmo',
            status: 'completed',
            timestamp: ts(inRange),
            transactionId: 'bt-4',
        });
        await setFirestoreDoc('enrollment', 'pending1', {
            status: 'pending',
            finalCost: 300,
            timestamp: ts(inRange),
            contactEmail: 'fam@example.com',
            studentName: 'Kid',
        });
        await setFirestoreDoc('enrollment', 'enrolled1', {
            status: 'enrolled',
            finalCost: 300,
            timestamp: ts(inRange),
            contactEmail: 'fam@example.com',
            studentName: 'Kid',
            studentId: 'kid1',
            transactionId: 'bt-5',
        });
        await setFirestoreDoc('students', 'kid1', {
            first_name: 'Kid',
            primary_first_name: 'Robin',
            primary_last_name: 'Parent',
        });
        await setFirestoreDoc('enrollment', 'free1', {
            status: 'enrolled',
            finalCost: 0,
            timestamp: ts(inRange),
            contactEmail: 'free@example.com',
            studentName: 'Free',
            transactionId: '',
        });
    });

    afterAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    const load = async (idToken: string) =>
        callFunction<
            GetFinanceTransactionsRequest,
            GetFinanceTransactionsResponse
        >({ functionName: 'getFinanceTransactions', data: range, idToken });

    const byId = (rows: FinanceTransaction[] | undefined, id: string) =>
        rows?.find((r) => r.id === id);

    it('is limited to finance users, not every admin', async () => {
        expect(
            (
                await callFunction({
                    functionName: 'getFinanceTransactions',
                    data: range,
                })
            ).status
        ).toBe(403);
        expect((await load(otherUser.idToken)).status).toBe(403);
        expect((await load(adminOnlyUser.idToken)).status).toBe(403);
        expect((await load(financeUser.idToken)).status).toBe(200);
    });

    it('returns completed money-in from every source within the range', async () => {
        const result = await load(adminUser.idToken);
        expect(result.status).toBe(200);
        const ids = result.data?.transactions.map((t) => t.id).sort();
        expect(ids).toEqual([
            'donation_venmo/venmo1',
            'enrollment/enrolled1',
            'payment/legacyService',
            'payment/outfitter1',
        ]);

        const rows = result.data?.transactions;
        expect(byId(rows, 'payment/outfitter1')?.categoryName).toBe(
            'Outfitter / merch (commission)'
        );
        expect(byId(rows, 'enrollment/enrolled1')?.categoryId).toBe('tuition');
        expect(byId(rows, 'enrollment/enrolled1')?.payerName).toBe(
            'Robin Parent'
        );
        expect(byId(rows, 'donation_venmo/venmo1')?.categoryId).toBe(
            'donation'
        );
        expect(byId(rows, 'payment/legacyService')?.categoryId).toBe('');
        expect(byId(rows, 'payment/legacyService')?.categoryName).toBe(
            'Uncategorized'
        );
        expect(result.data?.braintreeStatusLoaded).toBe(false);
    });

    it('rejects oversized or invalid ranges', async () => {
        const result = await callFunction({
            functionName: 'getFinanceTransactions',
            data: { from: '2020-01-01T00:00:00Z', to: '2026-01-01T00:00:00Z' },
            idToken: adminUser.idToken,
        });
        expect(result.status).toBe(400);
    });

    it('re-categorizes a row without touching the source record', async () => {
        const set = await callFunction({
            functionName: 'setTransactionCategory',
            data: { id: 'payment/legacyService', categoryId: 'medical-class' },
            idToken: financeUser.idToken,
        });
        expect(set.status).toBe(200);

        const row = byId(
            (await load(adminUser.idToken)).data?.transactions,
            'payment/legacyService'
        );
        expect(row?.categoryId).toBe('medical-class');
        expect(row?.categoryOverridden).toBe(true);
    });

    it("undoing a change restores the record's own category", async () => {
        const undo = await callFunction({
            functionName: 'setTransactionCategory',
            data: { id: 'payment/legacyService', categoryId: '' },
            idToken: financeUser.idToken,
        });
        expect(undo.status).toBe(200);

        const row = byId(
            (await load(adminUser.idToken)).data?.transactions,
            'payment/legacyService'
        );
        expect(row?.categoryId).toBe('');
        expect(row?.categoryOverridden).toBe(false);
    });

    it('validates re-categorize requests', async () => {
        for (const data of [
            { id: '../admins/x', categoryId: 'donation' },
            { id: 'payment/legacyService', categoryId: 'nope' },
        ]) {
            const result = await callFunction({
                functionName: 'setTransactionCategory',
                data,
                idToken: adminUser.idToken,
            });
            expect(result.status).toBe(400);
        }
        const forbidden = await callFunction({
            functionName: 'setTransactionCategory',
            data: { id: 'payment/legacyService', categoryId: 'donation' },
            idToken: otherUser.idToken,
        });
        expect(forbidden.status).toBe(403);
    });

    it('reports the finance role', async () => {
        const result = await callFunction<void, string[]>({
            functionName: 'roles',
            idToken: financeUser.idToken,
        });
        expect(result.data).toEqual(['finance']);
    });
});
