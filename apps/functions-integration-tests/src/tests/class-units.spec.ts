import type {
    CreateClassRequest,
    CreateClassResponse,
} from '@sol/ts/firebase/api-types';
import { ADMIN_USER } from '../fixtures';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    setFirestoreDoc,
} from '../utils';

const SEMESTER = 'class-units';

const readyToPublish: CreateClassRequest = {
    semesterId: SEMESTER,
    name: 'Creek Walk',
    description: '',
    classType: 'Standard',
    gradeRangeStart: 2,
    gradeRangeEnd: 5,
    cost: 100,
    location: 'Creekside Campus',
    instructorIds: ['hazel'],
    weekday: 'M',
    dailyTimes: '9am-12pm',
    startDate: '2027-03-01T17:00:00.000Z',
    endDate: '2027-05-01T16:00:00.000Z',
    registrationEndDate: '2027-02-20T17:00:00.000Z',
    live: true,
};

describe('a class says which units it teaches before it is published', () => {
    let idToken: string;

    beforeAll(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        idToken = admin.idToken;
        await setFirestoreDoc('admins', admin.uid, {
            userId: admin.uid,
            email: ADMIN_USER.email,
        });
        await setFirestoreDoc('semesters', SEMESTER, { name: 'Spring 2027' });
        await setFirestoreDoc('units', 'cookfires', { name: 'Cookfires' });
    });

    const create = async (units: Partial<CreateClassRequest>) => {
        const { status, data } = await callFunction<
            CreateClassRequest,
            CreateClassResponse
        >({
            functionName: 'createClass',
            idToken,
            data: { ...readyToPublish, ...units },
        });
        return { status, classId: data?.classId ?? '' };
    };
    const update = (classId: string, changes: Partial<CreateClassRequest>) =>
        callFunction({
            functionName: 'updateClass',
            idToken,
            data: { ...readyToPublish, classId, ...changes },
        });
    const open = async (classId: string) => {
        const { data } = await callFunction<
            unknown,
            { class: { unitIds?: Array<string>; teachesNoUnits: boolean } }
        >({
            functionName: 'getClassForEdit',
            idToken,
            data: { semesterId: SEMESTER, classId },
        });
        return {
            unitIds: data?.class.unitIds,
            teachesNoUnits: data?.class.teachesNoUnits,
        };
    };

    it('is not published until staff answer', async () => {
        expect((await create({})).status).toBe(400);
        expect((await create({ unitIds: [] })).status).toBe(400);
    });

    it('can still be a draft', async () => {
        const { status, classId } = await create({ live: false });
        expect(status).toBe(200);
        expect(await open(classId)).toEqual({ teachesNoUnits: false });
    });

    it('is published with units, or with an answer that there are none', async () => {
        const withUnits = await create({ unitIds: ['cookfires'] });
        expect(withUnits.status).toBe(200);
        expect(await open(withUnits.classId)).toEqual({
            unitIds: ['cookfires'],
            teachesNoUnits: false,
        });

        expect((await update(withUnits.classId, { unitIds: [] })).status).toBe(
            400
        );
        expect(
            (await update(withUnits.classId, { teachesNoUnits: true })).status
        ).toBe(200);
        expect(await open(withUnits.classId)).toEqual({
            teachesNoUnits: true,
        });
    });

    it('can be taken down without an answer', async () => {
        const { classId } = await create({ teachesNoUnits: true });
        expect((await update(classId, { live: false })).status).toBe(200);
    });
});
