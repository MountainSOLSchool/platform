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
    getFirestoreDoc,
    setFirestoreDoc,
} from '../utils';

const SEMESTER = 'class-sliding-scale';

const draft: CreateClassRequest = {
    semesterId: SEMESTER,
    name: 'Creek Walk',
    description: '',
    classType: 'Standard',
    gradeRangeStart: 2,
    gradeRangeEnd: 5,
    cost: 100,
    location: 'Creekside Campus',
    instructorIds: [],
    weekday: 'M',
    dailyTimes: '9am-12pm',
    startDate: '',
    endDate: '',
    registrationEndDate: '',
    live: false,
};

describe('a class only has a sliding scale when staff set one', () => {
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
    });

    const create = async () => {
        const { data } = await callFunction<
            CreateClassRequest,
            CreateClassResponse
        >({ functionName: 'createClass', idToken, data: draft });
        return data?.classId ?? '';
    };
    const update = (classId: string, range: Record<string, number | null>) =>
        callFunction({
            functionName: 'updateClass',
            idToken,
            data: { ...draft, classId, ...range },
        });
    const open = async (classId: string) => {
        const { data } = await callFunction<
            unknown,
            { class: Record<string, unknown> }
        >({
            functionName: 'getClassForEdit',
            idToken,
            data: { semesterId: SEMESTER, classId },
        });
        return data?.class ?? {};
    };
    const stored = (classId: string) =>
        getFirestoreDoc(`semesters/${SEMESTER}/classes`, classId);

    it('keeps the amounts staff set', async () => {
        const classId = await create();
        await update(classId, {
            paymentRangeLowest: 50,
            paymentRangeHighest: 150,
        });
        expect(await open(classId)).toMatchObject({
            paymentRangeLowest: 50,
            paymentRangeHighest: 150,
        });
    });

    it('has none when the browser sends the empty amounts as null', async () => {
        const classId = await create();
        await update(classId, {
            paymentRangeLowest: 50,
            paymentRangeHighest: 150,
        });
        const { status } = await update(classId, {
            paymentRangeLowest: null,
            paymentRangeHighest: null,
        });
        expect(status).toBe(200);
        expect(await stored(classId)).not.toHaveProperty(
            'payment_range_lowest'
        );
        expect(await stored(classId)).not.toHaveProperty(
            'payment_range_highest'
        );
    });

    it('opens without one when an earlier save stored nulls', async () => {
        await setFirestoreDoc(`semesters/${SEMESTER}/classes`, 'saved-before', {
            name: 'Saved before',
            payment_range_lowest: null,
            payment_range_highest: null,
        });
        const opened = await open('saved-before');
        expect(opened['name']).toBe('Saved before');
        expect(opened).not.toHaveProperty('paymentRangeLowest');
        expect(opened).not.toHaveProperty('paymentRangeHighest');
    });
});
