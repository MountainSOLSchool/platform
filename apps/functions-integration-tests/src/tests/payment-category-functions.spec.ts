import {
    createTestUser,
    clearAuthEmulator,
    clearFirestoreEmulator,
    setFirestoreDoc,
    callFunction,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER, NON_ADMIN_USER } from '../fixtures';
import type {
    GetPaymentCategoriesResponse,
    PaymentCategoryInput,
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
} from '@sol/ts/firebase/api-types';

const servicePayment = (categoryId: string) => ({
    amount: 25,
    paymentMethodNonce: 'fake-valid-nonce',
    deviceData: '{}',
    paymentMethodType: 'CreditCard',
    payerName: 'Test Payer',
    payerEmail: 'payer@example.com',
    payerAddress: '1 Main St, Morgantown, WV, 26505',
    purpose: 'Outfitter pack',
    categoryId,
});

describe('Payment Category Functions', () => {
    let adminUser: TestUser;
    let nonAdminUser: TestUser;

    beforeAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();

        adminUser = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        nonAdminUser = await createTestUser(
            NON_ADMIN_USER.email,
            NON_ADMIN_USER.password
        );
        await setFirestoreDoc('admins', adminUser.uid, {
            userId: adminUser.uid,
            email: adminUser.email,
        });
    });

    afterAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    const list = async () =>
        (
            await callFunction<void, GetPaymentCategoriesResponse>({
                functionName: 'getPaymentCategories',
            })
        ).data?.categories ?? [];

    it('seeds the default categories for anonymous callers', async () => {
        const categories = await list();
        expect(categories.map((c) => c.id)).toEqual([
            'donation',
            'outfitter',
            'medical-class',
            'fundraiser-event',
            'tuition',
            'other-service',
        ]);
        expect(categories.find((c) => c.id === 'tuition')?.system).toBe(true);
    });

    it('rejects saves from non-admins', async () => {
        const data: SavePaymentCategoriesRequest = { categories: [] };
        expect(
            (
                await callFunction({
                    functionName: 'savePaymentCategories',
                    data,
                })
            ).status
        ).toBe(403);
        expect(
            (
                await callFunction({
                    functionName: 'savePaymentCategories',
                    data,
                    idToken: nonAdminUser.idToken,
                })
            ).status
        ).toBe(403);
    });

    it('rejects duplicate names', async () => {
        const result = await callFunction({
            functionName: 'savePaymentCategories',
            data: {
                categories: [
                    {
                        name: 'Raffle',
                        active: true,
                        order: 0,
                        showOnPaymentForm: true,
                    },
                    {
                        name: 'raffle ',
                        active: true,
                        order: 1,
                        showOnPaymentForm: true,
                    },
                ],
            },
            idToken: adminUser.idToken,
        });
        expect(result.status).toBe(400);
    });

    it.each([
        [
            {
                id: 'a/b',
                name: 'Bad id',
                active: true,
                order: 0,
                showOnPaymentForm: true,
            },
        ],
        [
            {
                name: 'x'.repeat(101),
                active: true,
                order: 0,
                showOnPaymentForm: true,
            },
        ],
        [
            {
                name: 'Not boolean',
                active: 'yes',
                order: 0,
                showOnPaymentForm: true,
            },
        ],
    ])('rejects invalid input %#', async (category) => {
        const result = await callFunction({
            functionName: 'savePaymentCategories',
            data: { categories: [category] },
            idToken: adminUser.idToken,
        });
        expect(result.status).toBe(400);
    });

    it('adds, renames, reorders and deactivates, but keeps system categories active', async () => {
        const inputs: PaymentCategoryInput[] = (await list()).map(
            ({ system: _system, ...c }) => ({
                ...c,
                active: c.id === 'outfitter' ? true : false,
                name: c.id === 'outfitter' ? 'Outfitter store' : c.name,
            })
        );
        inputs.reverse();
        inputs.push({
            name: 'Spring Gala 2027',
            active: true,
            order: 99,
            showOnPaymentForm: true,
        });

        const result = await callFunction<
            SavePaymentCategoriesRequest,
            SavePaymentCategoriesResponse
        >({
            functionName: 'savePaymentCategories',
            data: { categories: inputs },
            idToken: adminUser.idToken,
        });
        expect(result.status).toBe(200);

        const saved = result.data?.categories ?? [];
        expect(saved.map((c) => c.name)).toEqual(inputs.map((c) => c.name));
        expect(saved.find((c) => c.id === 'outfitter')?.name).toBe(
            'Outfitter store'
        );
        expect(saved.find((c) => c.id === 'fundraiser-event')?.active).toBe(
            false
        );
        expect(saved.find((c) => c.id === 'tuition')?.active).toBe(true);
        expect(saved.find((c) => c.id === 'donation')?.active).toBe(true);
        expect(saved.at(-1)?.id).toBeTruthy();
    });

    it('adds a category the way the browser sends it, with a null id', async () => {
        const before = await list();
        const result = await callFunction<
            unknown,
            SavePaymentCategoriesResponse
        >({
            functionName: 'savePaymentCategories',
            data: {
                categories: [
                    ...before,
                    {
                        id: null,
                        name: 'Raffle',
                        description: null,
                        active: true,
                        order: before.length,
                        showOnPaymentForm: true,
                    },
                ],
            },
            idToken: adminUser.idToken,
        });
        expect(result.status).toBe(200);
        const saved = result.data?.categories ?? [];
        expect(saved.map((c) => c.name)).toEqual([
            ...before.map((c) => c.name),
            'Raffle',
        ]);
        expect(saved.at(-1)?.id).toBeTruthy();
    });

    it('accepts a payment in an active category', async () => {
        const result = await callFunction({
            functionName: 'payment',
            data: servicePayment('outfitter'),
        });
        expect(result.status).toBe(200);
    });

    it('rejects a payment in an inactive or unknown category', async () => {
        for (const categoryId of ['fundraiser-event', 'nope', '', 'a/b']) {
            const result = await callFunction({
                functionName: 'payment',
                data: servicePayment(categoryId),
            });
            expect(result.status).toBe(400);
        }
    });
});
