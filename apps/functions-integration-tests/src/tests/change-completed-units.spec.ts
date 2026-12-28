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
});
