import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    setFirestoreDoc,
} from '../utils';

const semesterId = 'spring2025';

describe('an old class that holds one teacher instead of a list', () => {
    let idToken: string;

    beforeAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc('teachers', 'ash', {
            first_name: 'Ash',
            last_name: 'Teacher',
        });
        const ash = new FirestoreRef('teachers/ash');
        for (const [id, instructors] of [
            ['alone', ash],
            ['listed', [ash]],
            ['none', null],
        ] as const) {
            await setFirestoreDoc(`semesters/${semesterId}/classes`, id, {
                name: id,
                instructors,
            });
        }
    });

    it('is listed for staff with the rest of its semester', async () => {
        const { status, data } = await callFunction<
            unknown,
            { classes: Array<{ id: string; instructors: Array<unknown> }> }
        >({
            functionName: 'getClassesForAdmin',
            data: { semesterId },
            idToken,
        });
        expect(status).toBe(200);
        const ash = { id: 'ash', firstName: 'Ash', lastName: 'Teacher' };
        expect(
            data?.classes.map(({ id, instructors }) => [id, instructors])
        ).toEqual([
            ['alone', [ash]],
            ['listed', [ash]],
            ['none', []],
        ]);
    });

    it('opens for editing with its teacher', async () => {
        const { data } = await callFunction<
            unknown,
            { class: { instructorIds: Array<string> } }
        >({
            functionName: 'getClassForEdit',
            data: { semesterId, classId: 'alone' },
            idToken,
        });
        expect(data?.class.instructorIds).toEqual(['ash']);
    });
});
