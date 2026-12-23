import {
    createTestUser,
    clearAuthEmulator,
    clearFirestoreEmulator,
    setFirestoreDoc,
    callFunction,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER, NON_ADMIN_USER, AMOUNT_DISCOUNT } from '../fixtures';
import type {
    CreateDiscountRequest,
    CreateDiscountResponse,
    GetDiscountsResponse,
    GetDiscountResponse,
    UpdateDiscountRequest,
    UpdateDiscountResponse,
    DeleteDiscountResponse,
} from '@sol/ts/firebase/api-types';

describe('Discount Functions', () => {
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

    describe('Auth guard', () => {
        it('should reject unauthenticated requests', async () => {
            const result = await callFunction<CreateDiscountRequest>({
                functionName: 'discounts/createDiscount',
                data: AMOUNT_DISCOUNT,
            });
            expect(result.status).toBe(403);
        });

        it('should reject non-admin users', async () => {
            const result = await callFunction<CreateDiscountRequest>({
                functionName: 'discounts/createDiscount',
                data: AMOUNT_DISCOUNT,
                idToken: nonAdminUser.idToken,
            });
            expect(result.status).toBe(403);
        });
    });

    describe('CRUD lifecycle', () => {
        let discountId: string;

        it('should create a discount', async () => {
            const result = await callFunction<
                CreateDiscountRequest,
                CreateDiscountResponse
            >({
                functionName: 'discounts/createDiscount',
                data: AMOUNT_DISCOUNT,
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(true);
            expect(result.data?.discountId).toBeDefined();
            discountId = result.data!.discountId;
        });

        it('should get the discount by ID', async () => {
            const result = await callFunction<
                { id: string },
                GetDiscountResponse
            >({
                functionName: 'discounts/getDiscount',
                data: { id: discountId },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.discount).not.toBeNull();
            expect(result.data?.discount?.id).toBe(discountId);
            expect(result.data?.discount?.code).toBe(
                AMOUNT_DISCOUNT.code.toUpperCase()
            );
            expect(result.data?.discount?.type).toBe(AMOUNT_DISCOUNT.type);
            expect(result.data?.discount?.active).toBe(AMOUNT_DISCOUNT.active);
            expect(result.data?.discount?.amount).toBe(AMOUNT_DISCOUNT.amount);
        });

        it('should list all discounts', async () => {
            const result = await callFunction<void, GetDiscountsResponse>({
                functionName: 'discounts/getDiscounts',
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.discounts).toBeDefined();
            expect(result.data!.discounts.length).toBeGreaterThanOrEqual(1);

            const found = result.data!.discounts.find(
                (d) => d.id === discountId
            );
            expect(found).toBeDefined();
        });

        it('should update the discount', async () => {
            const updateData: UpdateDiscountRequest = {
                id: discountId,
                code: 'UPDATED',
                type: 'percent',
                active: false,
                percent: 15,
            };

            const result = await callFunction<
                UpdateDiscountRequest,
                UpdateDiscountResponse
            >({
                functionName: 'discounts/updateDiscount',
                data: updateData,
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(true);
        });

        it('should reflect updates when fetched', async () => {
            const result = await callFunction<
                { id: string },
                GetDiscountResponse
            >({
                functionName: 'discounts/getDiscount',
                data: { id: discountId },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.discount?.code).toBe('UPDATED');
            expect(result.data?.discount?.type).toBe('percent');
            expect(result.data?.discount?.active).toBe(false);
            expect(result.data?.discount?.percent).toBe(15);
        });

        it('should delete the discount', async () => {
            const result = await callFunction<
                { id: string },
                DeleteDiscountResponse
            >({
                functionName: 'discounts/deleteDiscount',
                data: { id: discountId },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(true);
        });

        it('should return null for deleted discount', async () => {
            const result = await callFunction<
                { id: string },
                GetDiscountResponse
            >({
                functionName: 'discounts/getDiscount',
                data: { id: discountId },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.discount).toBeNull();
        });
    });

    describe('Validation', () => {
        it('should reject create without code', async () => {
            const result = await callFunction<Partial<CreateDiscountRequest>>({
                functionName: 'discounts/createDiscount',
                data: { type: 'amount', active: true },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(400);
            expect(result.error).toContain('code and type are required');
        });

        it('should reject create without type', async () => {
            const result = await callFunction<Partial<CreateDiscountRequest>>({
                functionName: 'discounts/createDiscount',
                data: { code: 'TEST', active: true } as CreateDiscountRequest,
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(400);
            expect(result.error).toContain('code and type are required');
        });

        it('should return 404 when updating nonexistent discount', async () => {
            const result = await callFunction<UpdateDiscountRequest>({
                functionName: 'discounts/updateDiscount',
                data: {
                    id: 'nonexistent-id',
                    code: 'TEST',
                    type: 'amount',
                    active: true,
                },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(404);
            expect(result.error).toContain('Discount not found');
        });

        it('should return 404 when deleting nonexistent discount', async () => {
            const result = await callFunction<{ id: string }>({
                functionName: 'discounts/deleteDiscount',
                data: { id: 'nonexistent-id' },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(404);
            expect(result.error).toContain('Discount not found');
        });

        it('should return 400 when getting discount without id', async () => {
            const result = await callFunction<{ id: string }>({
                functionName: 'discounts/getDiscount',
                data: {} as unknown as { id: string },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(400);
            expect(result.error).toContain('id is required');
        });
    });

    describe('Duplicate code prevention', () => {
        let existingId: string;

        beforeAll(async () => {
            const result = await callFunction<
                CreateDiscountRequest,
                CreateDiscountResponse
            >({
                functionName: 'discounts/createDiscount',
                data: {
                    code: 'UNIQUECODE',
                    type: 'amount',
                    active: true,
                    amount: 10,
                },
                idToken: adminUser.idToken,
            });
            existingId = result.data!.discountId;
        });

        afterAll(async () => {
            await callFunction<{ id: string }>({
                functionName: 'discounts/deleteDiscount',
                data: { id: existingId },
                idToken: adminUser.idToken,
            });
        });

        it('should reject create with duplicate code', async () => {
            const result = await callFunction<
                CreateDiscountRequest,
                CreateDiscountResponse
            >({
                functionName: 'discounts/createDiscount',
                data: {
                    code: 'UNIQUECODE',
                    type: 'percent',
                    active: true,
                    percent: 5,
                },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(false);
            expect(result.data?.error).toBe('DUPLICATE_CODE');
        });

        it('should reject create with duplicate code (case-insensitive)', async () => {
            const result = await callFunction<
                CreateDiscountRequest,
                CreateDiscountResponse
            >({
                functionName: 'discounts/createDiscount',
                data: {
                    code: 'uniquecode',
                    type: 'percent',
                    active: true,
                    percent: 5,
                },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(false);
            expect(result.data?.error).toBe('DUPLICATE_CODE');
        });

        it('should reject update to a code used by another discount', async () => {
            const second = await callFunction<
                CreateDiscountRequest,
                CreateDiscountResponse
            >({
                functionName: 'discounts/createDiscount',
                data: {
                    code: 'SECONDCODE',
                    type: 'amount',
                    active: true,
                    amount: 5,
                },
                idToken: adminUser.idToken,
            });

            const result = await callFunction<
                UpdateDiscountRequest,
                UpdateDiscountResponse
            >({
                functionName: 'discounts/updateDiscount',
                data: {
                    id: second.data!.discountId,
                    code: 'UNIQUECODE',
                    type: 'amount',
                    active: true,
                    amount: 5,
                },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(false);
            expect(result.data?.error).toBe('DUPLICATE_CODE');

            await callFunction<{ id: string }>({
                functionName: 'discounts/deleteDiscount',
                data: { id: second.data!.discountId },
                idToken: adminUser.idToken,
            });
        });

        it('should allow updating a discount keeping its own code', async () => {
            const result = await callFunction<
                UpdateDiscountRequest,
                UpdateDiscountResponse
            >({
                functionName: 'discounts/updateDiscount',
                data: {
                    id: existingId,
                    code: 'UNIQUECODE',
                    type: 'percent',
                    active: false,
                    percent: 50,
                },
                idToken: adminUser.idToken,
            });

            expect(result.status).toBe(200);
            expect(result.data?.success).toBe(true);
        });
    });

    describe('Multiple discounts', () => {
        const createdIds: string[] = [];

        afterAll(async () => {
            for (const id of createdIds) {
                await callFunction<{ id: string }>({
                    functionName: 'discounts/deleteDiscount',
                    data: { id },
                    idToken: adminUser.idToken,
                });
            }
        });

        it('should list all created discounts', async () => {
            const discounts: CreateDiscountRequest[] = [
                { code: 'MULTI1', type: 'amount', active: true, amount: 10 },
                { code: 'MULTI2', type: 'percent', active: true, percent: 20 },
                {
                    code: 'MULTI3',
                    type: 'classes-percent',
                    active: false,
                    percent: 30,
                    classOrGroupIds: ['cls-1'],
                },
            ];

            for (const discount of discounts) {
                const result = await callFunction<
                    CreateDiscountRequest,
                    CreateDiscountResponse
                >({
                    functionName: 'discounts/createDiscount',
                    data: discount,
                    idToken: adminUser.idToken,
                });
                expect(result.status).toBe(200);
                createdIds.push(result.data!.discountId);
            }

            const listResult = await callFunction<void, GetDiscountsResponse>({
                functionName: 'discounts/getDiscounts',
                idToken: adminUser.idToken,
            });

            expect(listResult.status).toBe(200);
            expect(listResult.data!.discounts.length).toBeGreaterThanOrEqual(3);

            for (const id of createdIds) {
                expect(
                    listResult.data!.discounts.find((d) => d.id === id)
                ).toBeDefined();
            }
        });
    });

    it.each([
        'discounts',
        'discounts/',
        'discounts/missing',
        'discounts/constructor',
        'discounts/getDiscounts/extra',
    ])('answers 404 for %s', async (functionName) => {
        expect((await callFunction({ functionName })).status).toBe(404);
    });
});
