import type { SetClassUnitsRequest } from '@sol/ts/firebase/api-types';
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

describe('setClassUnits', () => {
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
        await setFirestoreDoc('units', 'knots', { name: 'Knots' });
        await seed({ units: [''] });
    });

    const seed = (change: Record<string, unknown>) =>
        setFirestoreDoc(`semesters/${SEMESTER}/classes`, 'camp', {
            name: 'Camp Cooking',
            live: true,
            students: [new FirestoreRef('students/rowan')],
            ...change,
        });
    const set = async (
        unitIds: Array<string>,
        change: Partial<SetClassUnitsRequest> = {}
    ) => {
        const { status, data } = await callFunction<SetClassUnitsRequest>({
            functionName: 'setClassUnits',
            data: { semesterId: SEMESTER, classId: 'camp', unitIds, ...change },
            idToken,
        });
        // The portal takes an answer without this as a failure.
        if (status === 200) expect(data).toEqual({ success: true });
        return status;
    };
    const staffSee = async () => {
        const { data } = await callFunction<
            { semesterId: string },
            { classes: Array<Record<string, unknown>> }
        >({
            functionName: 'getClassesForAdmin',
            data: { semesterId: SEMESTER },
            idToken,
        });
        return data?.classes[0];
    };

    it('says what a class taught, and leaves the rest alone', async () => {
        expect(await staffSee()).toMatchObject({
            unitIds: [],
            teachesNoUnits: false,
            hasOwnTopics: false,
        });
        expect(await set(['fire', 'knots', 'fire'])).toBe(200);
        expect(await staffSee()).toMatchObject({
            name: 'Camp Cooking',
            live: true,
            studentIds: ['rowan'],
            unitIds: ['fire', 'knots'],
            teachesNoUnits: false,
        });
    });

    it('remembers that a class taught none, until units are chosen', async () => {
        expect(await set([])).toBe(200);
        expect(await staffSee()).toMatchObject({ teachesNoUnits: true });
        expect(await set(['fire'])).toBe(200);
        expect(await staffSee()).toMatchObject({ teachesNoUnits: false });
    });

    it('never replaces units a class already has', async () => {
        await seed({ units: [new FirestoreRef('units/knots')] });
        expect(await set(['fire'])).toBe(409);
        expect(await set([])).toBe(409);
        expect(await staffSee()).toMatchObject({ unitIds: ['knots'] });
    });

    it('knows a class with topics of its own', async () => {
        await seed({ units: [new FirestoreRef('mallards_units/bugs')] });
        expect(await staffSee()).toMatchObject({
            unitIds: [],
            hasOwnTopics: true,
        });
    });

    it.each([
        ['a unit that does not exist', ['made-up'], {}, 400],
        ['a path in place of an ID', ['fire/x/y'], {}, 400],
        ['a class that does not exist', ['fire'], { classId: 'nope' }, 404],
        ['a path in place of a class', ['fire'], { classId: 'a/b/c' }, 400],
    ])('refuses %s', async (_, unitIds, change, status) => {
        expect(await set(unitIds, change)).toBe(status);
        expect(await staffSee()).toMatchObject({ unitIds: [] });
    });
});
