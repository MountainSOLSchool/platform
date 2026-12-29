import type { SetUnitsNotLearnedRequest } from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    setFirestoreDoc,
} from '../utils';

const SEMESTER = 'summer2026';
const CAMP = { semesterId: SEMESTER, classId: 'camp' };

describe('setUnitsNotLearned', () => {
    let idToken: string;

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc('semesters', SEMESTER, {});
        await setFirestoreDoc('units', 'fire', { name: 'Fire' });
        for (const id of ['camp', 'other']) {
            await setFirestoreDoc(`semesters/${SEMESTER}/classes`, id, {
                name: id,
                students: ['juniper', 'rowan'].map(
                    (student) => new FirestoreRef(`students/${student}`)
                ),
                units: [new FirestoreRef('units/fire')],
            });
        }
    });

    const set = (change: Partial<SetUnitsNotLearnedRequest> = {}) =>
        callFunction<SetUnitsNotLearnedRequest>({
            functionName: 'setUnitsNotLearned',
            data: {
                studentId: 'juniper',
                unitId: 'fire',
                classes: [CAMP],
                isNotLearned: true,
                ...change,
            },
            idToken,
        });
    const notLearned = async () => {
        const { data } = await callFunction<
            { semesterId: string },
            { classes: Array<{ id: string; notLearned: unknown }> }
        >({
            functionName: 'getClassesForAdmin',
            data: { semesterId: SEMESTER },
            idToken,
        });
        return Object.fromEntries(
            (data?.classes ?? []).map((c) => [c.id, c.notLearned])
        );
    };

    it('remembers one student at a time, and can take it back', async () => {
        const { status, data } = await set();
        expect(status).toBe(200);
        expect(data).toEqual({ success: true });
        await set({ studentId: 'rowan' });
        expect(await notLearned()).toEqual({
            camp: { fire: ['juniper', 'rowan'] },
            other: {},
        });
        await set({ isNotLearned: false });
        expect(await notLearned()).toMatchObject({ camp: { fire: ['rowan'] } });
    });

    it('answers for every class that taught the unit', async () => {
        await set({ classes: [CAMP, { ...CAMP, classId: 'other' }] });
        expect(await notLearned()).toEqual({
            camp: { fire: ['juniper'] },
            other: { fire: ['juniper'] },
        });
    });

    it.each<[string, Partial<SetUnitsNotLearnedRequest>]>([
        ['a student who was not in the class', { studentId: 'fern' }],
        ['a unit the class did not teach', { unitId: 'knots' }],
        ['a name that is not an ID', { unitId: 'fire.x' }],
        ['no class', { classes: [] }],
        [
            'one class that does not exist',
            { classes: [CAMP, { ...CAMP, classId: 'nope' }] },
        ],
    ])('refuses %s, and changes nothing', async (_, change) => {
        expect((await set(change)).status).toBe(400);
        expect(await notLearned()).toEqual({ camp: {}, other: {} });
    });
});
