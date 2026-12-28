import type {
    UnitPlanRequest,
    UnitPlanResponse,
} from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    setFirestoreDoc,
} from '../utils';

describe('unitPlan', () => {
    let idToken: string;
    const call = (data?: unknown) =>
        callFunction<UnitPlanRequest | undefined, UnitPlanResponse>({
            functionName: 'unitPlan',
            data: data as UnitPlanRequest,
            idToken,
        });
    const change = (semesterId: string, unitId: string, isPlanned = true) =>
        call({ change: { semesterId, unitId, isPlanned } });

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
    });

    it('starts empty, and keeps every change when two arrive at once', async () => {
        expect((await call()).data).toEqual({ plan: {} });
        await Promise.all([
            change('spring2027', 'fire'),
            change('spring2027', 'food'),
        ]);
        const { data } = await call();
        expect([...(data?.plan['spring2027'] ?? [])].sort()).toEqual([
            'fire',
            'food',
        ]);
    });

    it('refuses a change it does not understand', async () => {
        const statuses = await Promise.all([
            change('sometime', 'fire').then(({ status }) => status),
            change('spring2027', 'a/b').then(({ status }) => status),
            call({ change: null }).then(({ status }) => status),
        ]);
        expect(statuses).toEqual([400, 400, 400]);
        expect((await call()).data).toEqual({ plan: {} });
    });
});
