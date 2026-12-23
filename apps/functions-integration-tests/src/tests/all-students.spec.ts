import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    setFirestoreDoc,
} from '../utils';
import { ADMIN_USER } from '../fixtures';

describe('allStudents', () => {
    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
    });

    it('lists students with no school on file, and only the fields asked for', async () => {
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc('students', 'with-school', {
            first_name: 'Juniper',
            school: 'Sample School',
            allergies: 'bees',
        });
        await setFirestoreDoc('students', 'without-school', {
            first_name: 'Rowan',
        });

        const { data } = await callFunction<
            unknown,
            { students: Array<Record<string, string>> }
        >({
            functionName: 'allStudents',
            data: { fields: ['id', 'first_name', 'school'] },
            idToken: admin.idToken,
        });

        expect(data?.students).toHaveLength(2);
        expect(data?.students).toEqual(
            expect.arrayContaining([
                {
                    id: 'with-school',
                    first_name: 'Juniper',
                    school: 'Sample School',
                },
                { id: 'without-school', first_name: 'Rowan' },
            ])
        );
    });
});
