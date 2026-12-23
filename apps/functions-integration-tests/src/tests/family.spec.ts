import type { AlsoUpdate } from '@sol/student/domain';
import type {
    GetFamilyResponse,
    SaveFamilyRequest,
    SaveFamilyResponse,
} from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    getFirestoreDoc,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';

const person = (name: string, overrides = {}) => ({
    first_name: name,
    last_name: '',
    relationship: 'Aunt',
    phone: '304-555-0100',
    email: '',
    ...overrides,
});

const student = (firstName: string, overrides = {}) => ({
    first_name: firstName,
    last_name: 'Alder',
    school: 'Sample Elementary',
    birth_date: '2015-01-01',
    primary_first_name: 'Robin',
    primary_last_name: 'Alder',
    primary_email: 'robin@test.com',
    primary_phone: '304-555-0142',
    student_address: '12 Sample St',
    student_city: 'Morgantown',
    student_state: 'WV',
    student_zip: '26505',
    guardians: [person('Robin Alder', { resides_with_student: true })],
    code_word: 'salamander',
    authorized_pick_up_contacts: [person('May')],
    emergency_contacts: [person('May'), person('Ben')],
    doctor: 'Dr. Sample',
    doctor_phone: '304-555-0190',
    insurance_company: 'Sample Health',
    insurance_id: 'S-1',
    does_not_have_insurance: false,
    has_life_threatening_allergies: true,
    allergies: 'Bees',
    medications: [],
    ...overrides,
});

const address = {
    street: '9 New Rd',
    city: 'Fairmont',
    state: 'WV',
    zip: '26554',
};

describe('Family', () => {
    let parent: TestUser;
    let other: TestUser;

    const enroll = (user: TestUser, studentId: string) =>
        setFirestoreDoc('enrollment', `${user.uid}-${studentId}`, {
            userId: user.uid,
            studentId,
            status: 'enrolled',
            classes: [],
            timestamp: new FirestoreTimestamp(new Date()),
        });

    const get = async (user: TestUser) =>
        (
            await callFunction<object, GetFamilyResponse>({
                functionName: 'getFamily',
                idToken: user.idToken,
            })
        ).data!;

    const save = (user: TestUser, data: SaveFamilyRequest) =>
        callFunction<SaveFamilyRequest, SaveFamilyResponse>({
            functionName: 'saveFamily',
            idToken: user.idToken,
            data,
        });

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        parent = await createTestUser('parent@test.com', 'password123');
        other = await createTestUser('other@test.com', 'password123');
        await setFirestoreDoc('students', 'juniper', student('Juniper'));
        await setFirestoreDoc(
            'students',
            'wren',
            student('Wren', {
                authorized_pick_up_contacts: [person('Grandpa')],
            })
        );
        await setFirestoreDoc('students', 'theirs', student('Theirs'));
        await enroll(parent, 'juniper');
        await enroll(parent, 'wren');
        await enroll(other, 'theirs');
    });

    it('is filled in from the children the first time', async () => {
        const { family, children } = await get(parent);
        expect(family.address?.street).toBe('12 Sample St');
        expect(family.doctor).toEqual({
            name: 'Dr. Sample',
            phone: '304-555-0190',
        });
        expect(children.map(({ firstName }) => firstName).sort()).toEqual([
            'Juniper',
            'Wren',
        ]);
        // One of the two is the odd one out; which one is a coin toss here.
        expect(
            children.flatMap(({ different }) => Object.keys(different))
        ).toEqual(['pickup']);
        expect(await getFirestoreDoc('families', parent.uid)).toBeUndefined();
    });

    it('updates both children, and only the details that changed', async () => {
        const { data } = await save(parent, { changes: { address } });
        expect(data).toMatchObject({ family: { address } });

        for (const id of ['juniper', 'wren']) {
            expect(await getFirestoreDoc('students', id)).toMatchObject({
                student_address: '9 New Rd',
                student_zip: '26554',
                allergies: 'Bees',
                has_life_threatening_allergies: true,
                school: 'Sample Elementary',
                doctor: 'Dr. Sample',
            });
        }
        expect(await getFirestoreDoc('students', 'theirs')).toMatchObject({
            student_address: '12 Sample St',
        });
        expect((await get(parent)).family.address).toEqual(address);
    });

    it("keeps a child's own pickup people until the parent includes them", async () => {
        const { children } = await get(parent);
        const different = children.find((c) => c.different.pickup)!.id;
        const shares = children.find((c) => !c.different.pickup)!.id;
        const pickupOf = async (id: string) =>
            (await getFirestoreDoc('students', id))?.['code_word'];
        const pickup = { codeWord: 'heron', people: [] };

        const first = await save(parent, { changes: { pickup } });
        expect(first.data).toMatchObject({
            children: expect.arrayContaining([
                expect.objectContaining({
                    id: different,
                    different: {
                        pickup: expect.objectContaining({
                            codeWord: 'salamander',
                        }),
                    },
                }),
            ]),
        });
        expect(await pickupOf(shares)).toBe('heron');
        expect(await pickupOf(different)).toBe('salamander');

        await save(parent, {
            changes: { pickup },
            alsoUpdate: { pickup: [different] },
        });
        expect(await pickupOf(different)).toBe('heron');
    });

    it("keeps each child's answer about living with a guardian", async () => {
        await setFirestoreDoc(
            'students',
            'wren',
            student('Wren', {
                guardians: [
                    person('Robin Alder', { resides_with_student: false }),
                ],
            })
        );
        await save(parent, {
            changes: {
                guardians: [
                    {
                        name: 'Robin Alder',
                        relationship: 'Parent',
                        phone: '304-555-0199',
                        email: 'robin@test.com',
                    },
                ],
            },
        });
        const guardianOf = async (id: string) =>
            (await getFirestoreDoc('students', id))?.['guardians'];
        expect(await guardianOf('juniper')).toMatchObject([
            { phone: '304-555-0199', resides_with_student: true },
        ]);
        expect(await guardianOf('wren')).toMatchObject([
            { phone: '304-555-0199', resides_with_student: false },
        ]);
    });

    it('holds a new parent’s details before they have children', async () => {
        const newParent = await createTestUser('new@test.com', 'password123');
        await save(newParent, { changes: { address } });
        await save(newParent, {
            changes: { doctor: { name: 'Dr. New', phone: '304-555-0101' } },
        });
        expect(await get(newParent)).toEqual({
            family: {
                address,
                doctor: { name: 'Dr. New', phone: '304-555-0101' },
            },
            children: [],
            progress: {
                reviewed: { family: ['address', 'doctor'] },
                taking: {},
                unfinished: {},
            },
        });
    });

    it("refuses another family's child, and saves nothing", async () => {
        const { status } = await save(parent, {
            changes: { address },
            alsoUpdate: { address: ['juniper', 'theirs'] },
        });
        expect(status).toBe(403);
        await new Promise((resolve) => setTimeout(resolve, 1000));
        for (const id of ['juniper', 'theirs']) {
            expect(await getFirestoreDoc('students', id)).toMatchObject({
                student_address: '12 Sample St',
            });
        }
        expect(await getFirestoreDoc('families', parent.uid)).toBeUndefined();
    });

    it.each([
        ['a string', 'juniper'],
        ['nothing', null],
        ['a list with nothing in it', [null]],
    ])('refuses %s where a list of children belongs', async (_, ids) => {
        const { status } = await save(parent, {
            changes: { address },
            alsoUpdate: { address: ids } as unknown as AlsoUpdate,
        });
        expect(status).toBe(403);
        expect(await getFirestoreDoc('families', parent.uid)).toBeUndefined();
    });

    it('explains a mistake and saves nothing, not even the good parts', async () => {
        const { data } = await save(parent, {
            changes: { address, doctor: { name: '', phone: '555' } },
        });
        expect(data).toMatchObject({
            problems: [{ field: 'doctor.name' }, { field: 'doctor.phone' }],
        });
        expect(await getFirestoreDoc('students', 'juniper')).toMatchObject({
            student_address: '12 Sample St',
        });
    });

    it('cannot be used to change anything outside the shared details', async () => {
        await save(parent, {
            changes: {
                address: { ...address, allergies: 'None' },
                allergies: 'None',
                first_name: 'Changed',
            } as SaveFamilyRequest['changes'],
        });
        expect(await getFirestoreDoc('students', 'juniper')).toMatchObject({
            first_name: 'Juniper',
            allergies: 'Bees',
        });
        expect(
            JSON.stringify(await getFirestoreDoc('families', parent.uid))
        ).not.toContain('None');
    });
});
