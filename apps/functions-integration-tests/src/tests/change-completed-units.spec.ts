import type {
    ChangeCompletedUnitsRequest,
    ChangeCompletedUnitsResponse,
} from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    getFirestoreDoc,
    setFirestoreDoc,
} from '../utils';

describe('changeCompletedUnits', () => {
    let idToken: string;
    const change = (changes: ChangeCompletedUnitsRequest['changes']) =>
        callFunction<ChangeCompletedUnitsRequest, ChangeCompletedUnitsResponse>(
            { functionName: 'changeCompletedUnits', data: { changes }, idToken }
        );

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc('units', 'fire', { name: 'Fire' });
        await setFirestoreDoc('units', 'knots', { name: 'Knots' });
        await setFirestoreDoc('units', 'trail', {
            name: 'Trail work',
            is_repeatable: true,
        });
        await setFirestoreDoc('students', 'juniper', { first_name: 'Juniper' });
        await setFirestoreDoc('students', 'rowan', { first_name: 'Rowan' });
    });

    const add = (studentId: string, ...units: Array<string>) => ({
        studentId,
        add: units,
        remove: [],
    });
    const unitsOf = async (id: string) =>
        JSON.stringify(
            (await getFirestoreDoc('students', id))?.['completed_units'] ?? []
        );

    it('adds units to a whole class, and says who was new to each', async () => {
        await change([add('juniper', 'knots')]);
        const { data } = await change([
            add('juniper', 'fire', 'knots'),
            add('rowan', 'fire'),
        ]);

        expect(data?.applied).toEqual([
            { studentId: 'juniper', add: ['fire'], remove: [] },
            { studentId: 'rowan', add: ['fire'], remove: [] },
        ]);
        expect(await unitsOf('juniper')).toContain('knots');
        expect(await unitsOf('juniper')).toContain('fire');
        expect(await getFirestoreDoc('students', 'juniper')).toMatchObject({
            first_name: 'Juniper',
        });
    });

    it('takes back exactly what it added', async () => {
        await change([add('juniper', 'knots')]);
        await change([add('juniper', 'fire')]);
        await change([{ studentId: 'juniper', add: [], remove: ['fire'] }]);
        expect(await unitsOf('juniper')).toContain('knots');
        expect(await unitsOf('juniper')).not.toContain('fire');
    });

    it.each([
        ['a student who does not exist', [add('nobody', 'fire')]],
        ['a unit that does not exist', [add('rowan', 'made-up')]],
        ['a give-back unit, which needs a path', [add('rowan', 'trail')]],
        ['the same student twice', [add('rowan', 'fire'), add('rowan')]],
        [
            'adding and removing the same unit',
            [{ studentId: 'rowan', add: ['fire'], remove: ['fire'] }],
        ],
        ['no one', []],
        ['a path in place of an ID', [add('rowan/x', 'fire')]],
    ])('refuses %s, and changes no one', async (_, changes) => {
        const { status } = await change([
            ...changes,
            ...(changes.length ? [add('juniper', 'fire')] : []),
        ]);
        expect(status).toBe(400);
        expect(await unitsOf('juniper')).toBe('[]');
    });

    describe('for a class that has ended', () => {
        const CLASS = { semesterId: 'winter2027', classId: 'scouts' };
        const mark = (
            changes: ChangeCompletedUnitsRequest['changes'],
            markedClass: ChangeCompletedUnitsRequest['markedClass']
        ) =>
            callFunction<ChangeCompletedUnitsRequest>({
                functionName: 'changeCompletedUnits',
                data: { changes, markedClass },
                idToken,
            });
        const staffSee = async () => {
            const { data } = await callFunction<
                { semesterId: string },
                { classes: Array<Record<string, unknown>> }
            >({
                functionName: 'getClassesForAdmin',
                data: { semesterId: CLASS.semesterId },
                idToken,
            });
            return data?.classes[0];
        };

        beforeEach(async () => {
            await setFirestoreDoc('semesters', CLASS.semesterId, {});
            await setFirestoreDoc('mallards_units', 'bugs', { name: 'Bugs' });
            await setFirestoreDoc(
                `semesters/${CLASS.semesterId}/classes`,
                CLASS.classId,
                {
                    name: 'Winter Scouts',
                    students: [new FirestoreRef('students/rowan')],
                    units: [
                        new FirestoreRef('units/fire'),
                        new FirestoreRef('units/trail'),
                        new FirestoreRef('mallards_units/bugs'),
                        '',
                    ],
                }
            );
        });

        it('remembers that staff are done, until they take it back', async () => {
            expect(await staffSee()).toMatchObject({
                studentIds: ['rowan'],
                unitIds: ['fire', 'trail'],
                unitsToMark: 1,
            });
            expect(await staffSee()).not.toHaveProperty('unitsMarkedOn');

            await mark([add('rowan', 'fire')], { ...CLASS, isMarked: true });
            expect(await unitsOf('rowan')).toContain('fire');
            expect(await staffSee()).toMatchObject({
                name: 'Winter Scouts',
                unitsMarkedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/),
            });

            await mark([{ studentId: 'rowan', add: [], remove: ['fire'] }], {
                ...CLASS,
                isMarked: false,
            });
            expect(await staffSee()).not.toHaveProperty('unitsMarkedOn');
        });

        it('can be done with nobody else to mark', async () => {
            const { status } = await mark([], { ...CLASS, isMarked: true });
            expect(status).toBe(200);
            expect(await staffSee()).toHaveProperty('unitsMarkedOn');
        });

        it.each([
            ['that does not exist', { ...CLASS, classId: 'made-up' }],
            ['given as a path', { ...CLASS, classId: 'scouts/x/y' }],
        ])('refuses one %s, and changes no one', async (_, wrong) => {
            const { status } = await mark([add('rowan', 'fire')], {
                ...wrong,
                isMarked: true,
            });
            expect(status).toBe(400);
            expect(await unitsOf('rowan')).toBe('[]');
        });
    });
});
