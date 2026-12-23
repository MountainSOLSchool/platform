import type {
    ChildDetails,
    FamilyChild,
    StudentForm,
} from '@sol/student/domain';
import type {
    GetFamilyResponse,
    SaveChildRequest,
    SaveFamilyProgressRequest,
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

const basics = {
    firstName: 'Fern',
    lastName: 'Alder',
    birthDate: '2018-03-09',
};
const health: ChildDetails['health'] = {
    hasLifeThreateningAllergy: true,
    allergies: 'Bees. EpiPen, then 911.',
    medications: [{ name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. S' }],
    mayGiveMedication: false,
    heightFeet: 4,
    heightInches: 0,
    weightPounds: 61,
    medicalNotes: 'Wears glasses',
};
const guardian = {
    name: 'Robin Alder',
    relationship: 'Mother',
    phone: '304-555-0142',
    email: 'robin@test.com',
};

describe('Children', () => {
    let parent: TestUser;
    let other: TestUser;

    const call = <T>(user: TestUser, functionName: string, data?: object) =>
        callFunction<object, T>({ functionName, idToken: user.idToken, data });
    const get = async (user: TestUser) =>
        (await call<GetFamilyResponse>(user, 'getFamily')).data!;
    const saveChild = (user: TestUser, data: SaveChildRequest) =>
        call<GetFamilyResponse>(user, 'saveChild', data);
    const saveProgress = (user: TestUser, data: SaveFamilyProgressRequest) =>
        call(user, 'saveFamilyProgress', data);
    const addFern = async (user: TestUser): Promise<FamilyChild> => {
        const { data } = await saveChild(user, { changes: { basics } });
        return data!.children.find(({ firstName }) => firstName === 'Fern')!;
    };

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        parent = await createTestUser('parent@test.com', 'password123');
        other = await createTestUser('other@test.com', 'password123');
        for (const [user, id] of [
            [parent, 'juniper'],
            [other, 'theirs'],
        ] as const) {
            await setFirestoreDoc('students', id, {
                first_name: 'Juniper',
                last_name: 'Alder',
                birth_date: '2015-06-15T04:00:00.000Z',
                school: 'Sample Elementary',
                medical_notes: 'Before',
                completed_units: [],
                emergency_contacts: [],
                guardians: [{ first_name: 'Robin Alder', last_name: '' }],
            });
            await setFirestoreDoc('enrollment', `enrollment-${id}`, {
                userId: user.uid,
                studentId: id,
                status: 'enrolled',
                classes: [],
                timestamp: new FirestoreTimestamp(new Date()),
            });
        }
    });

    it("saves every health answer to the child's record, where staff and the current enrollment read it", async () => {
        const { data } = await saveChild(parent, {
            childId: 'juniper',
            changes: { health },
        });
        expect(data?.children[0].details.health).toEqual(health);
        expect(await getFirestoreDoc('students', 'juniper')).toMatchObject({
            has_life_threatening_allergies: true,
            allergies: 'Bees. EpiPen, then 911.',
            medications: health.medications,
            authorized_to_administer_meds: 'No',
            heightFeet: 4,
            heightInches: 0,
            weightPounds: 61,
            medical_notes: 'Wears glasses',
            // Untouched.
            school: 'Sample Elementary',
            birth_date: '2015-06-15T04:00:00.000Z',
        });
        const form = await call<{ student: StudentForm }>(
            parent,
            'getMyStudent',
            { studentId: 'juniper' }
        );
        expect(form.data?.student).toMatchObject({
            hasLifeThreateningAllergies: true,
            allergies: 'Bees. EpiPen, then 911.',
            medications: health.medications,
            authorizedToAdministerMedication: 'No',
            weightImperial: 61,
            medicalNotes: 'Wears glasses',
        });
    });

    it('adds a child who is going, without a student record yet', async () => {
        const fern = await addFern(parent);
        expect(fern).toMatchObject({ isNew: true, details: { basics } });
        const { children, progress } = await get(parent);
        expect(children.map(({ firstName }) => firstName)).toEqual([
            'Juniper',
            'Fern',
        ]);
        expect(progress.going).toEqual([fern.id]);
        expect(await getFirestoreDoc('students', fern.id)).toBeUndefined();

        await saveChild(parent, { childId: fern.id, changes: { health } });
        const [, saved] = (await get(parent)).children;
        expect(saved.details).toMatchObject({ basics, health });
    });

    it('selects a child already on file instead of adding them twice', async () => {
        const again = {
            firstName: ' juniper',
            lastName: 'ALDER',
            birthDate: '2015-6-15',
        };
        const { data } = await saveChild(parent, {
            changes: { basics: again },
        });
        expect(data?.children).toHaveLength(1);
        expect(data?.progress.going).toEqual(['juniper']);

        const fern = await addFern(parent);
        await addFern(parent);
        const { children, progress } = await get(parent);
        expect(children).toHaveLength(2);
        expect(progress.going).toEqual(['juniper', fern.id]);
    });

    it('asks who an added child lives with once there are guardians', async () => {
        const newParent = await createTestUser('new@test.com', 'password123');
        const livesWith = async () =>
            (await get(newParent)).children[0].details.livesWith;
        const fern = await addFern(newParent);
        expect(await livesWith()).toBeUndefined();
        await call(newParent, 'saveFamily', {
            changes: { guardians: [guardian] },
        });
        expect(await livesWith()).toEqual([{ name: 'Robin Alder' }]);
        const answers = [{ name: 'Robin Alder', lives: false }];
        await saveChild(newParent, {
            childId: fern.id,
            changes: { livesWith: answers },
        });
        expect(await livesWith()).toEqual(answers);
    });

    it("refuses another family's children, and changes nothing", async () => {
        const theirFern = await addFern(other);
        for (const childId of ['theirs', theirFern.id, 'a/b', '..']) {
            const save = await saveChild(parent, {
                childId,
                changes: { health },
            });
            expect(save.status).toBe(403);
            const remove = await call(parent, 'removeChild', { childId });
            expect(remove.status).toBe(403);
            const going = await saveProgress(parent, { going: [childId] });
            expect(going.status).toBe(400);
        }
        expect(await getFirestoreDoc('students', 'theirs')).toMatchObject({
            medical_notes: 'Before',
        });
        expect((await get(other)).children).toHaveLength(2);
        expect((await get(parent)).children).toHaveLength(1);
    });

    it('takes back an added child and their answers, but never an enrolled one', async () => {
        const fern = await addFern(parent);
        await saveProgress(parent, {
            unfinished: {
                screen: `${fern.id}-health`,
                answers: { health: {} },
            },
        });
        const enrolled = await call(parent, 'removeChild', {
            childId: 'juniper',
        });
        expect(enrolled.status).toBe(403);
        await call(parent, 'removeChild', { childId: fern.id });
        const { children, progress } = await get(parent);
        expect(children.map(({ id }) => id)).toEqual(['juniper']);
        expect(progress).toEqual({
            going: [],
            reviewed: {},
            taking: {},
            unfinished: {},
        });
    });

    it('keeps unfinished answers until their screen is saved', async () => {
        const answers = { health: { allergies: 'Be', heightFeet: '' } };
        await saveProgress(parent, {
            going: ['juniper'],
            unfinished: { screen: 'juniper-health', answers },
        });
        await saveProgress(parent, {
            unfinished: { screen: 'home', answers: { address: {} } },
        });
        expect((await get(parent)).progress).toEqual({
            going: ['juniper'],
            reviewed: {},
            taking: {},
            unfinished: { 'juniper-health': answers, home: { address: {} } },
        });
        expect(await getFirestoreDoc('students', 'juniper')).toMatchObject({
            medical_notes: 'Before',
        });

        await saveChild(parent, {
            childId: 'juniper',
            changes: { health },
            screen: 'juniper-health',
        });
        await saveProgress(parent, { unfinished: { screen: 'home' } });
        expect((await get(parent)).progress).toEqual({
            going: ['juniper'],
            reviewed: { juniper: ['health'] },
            taking: {},
            unfinished: {},
        });
        expect((await get(other)).progress).toEqual({
            reviewed: {},
            taking: {},
            unfinished: {},
        });
    });

    it('keeps only so many unfinished screens, but always the ones it has', async () => {
        const keep = async (screen: string) =>
            (
                await saveProgress(parent, {
                    unfinished: { screen, answers: { typed: screen } },
                })
            ).status;
        for (let i = 0; i < 30; i++) {
            expect(await keep(`screen-${i}`)).toBe(200);
        }
        expect(await keep('one-more')).toBe(400);
        expect(await keep('screen-3')).toBe(200);
        await saveProgress(parent, { unfinished: { screen: 'screen-0' } });
        expect(await keep('one-more')).toBe(200);
    });

    it('explains mistakes and saves nothing', async () => {
        const { data } = await saveChild(parent, {
            childId: 'juniper',
            changes: { health: { ...health, weightPounds: 6100 } },
        });
        expect(data).toMatchObject({
            problems: [{ field: 'health.weightPounds' }],
        });
        const nameless = await saveChild(parent, { changes: { health } });
        expect(nameless.data).toHaveProperty('problems');
        expect((await get(parent)).children).toHaveLength(1);
        expect(await getFirestoreDoc('students', 'juniper')).toMatchObject({
            medical_notes: 'Before',
        });
    });
});
