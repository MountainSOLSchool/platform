import type { AllCompletedUnitsResponse } from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    setFirestoreDoc,
} from '../utils';

describe('allCompletedUnits', () => {
    it('gives unit ids only, for students who have completed something', async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const { uid, idToken } = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        await setFirestoreDoc('admins', uid, { userId: uid });
        for (const id of ['juniper', 'rowan']) {
            await setFirestoreDoc('students', id, {
                first_name: id,
                allergies: 'Private',
            });
        }
        await setFirestoreDoc('units', 'fire', { name: 'Fire' });
        await callFunction({
            functionName: 'changeCompletedUnits',
            data: {
                changes: [{ studentId: 'juniper', add: ['fire'], remove: [] }],
            },
            idToken,
        });

        const { data } = await callFunction<
            undefined,
            AllCompletedUnitsResponse
        >({ functionName: 'allCompletedUnits', data: undefined, idToken });

        expect(data).toEqual({
            students: [{ studentId: 'juniper', unitIds: ['fire'] }],
        });
    });
});
