import {
    endOfSchoolDay,
    SemesterClass,
    startOfSchoolDay,
} from '@sol/classes/domain';
import type { GetEnrollmentMessagesResponse } from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    setFirestoreDoc,
} from '../utils';
import { ADMIN_USER } from '../fixtures';

const SEMESTER = 'this-term';
const HOUR_MS = 3_600_000;

/** As the date pickers save a day: the moment it begins. */
const today = startOfSchoolDay(Date.now());
const yesterday = startOfSchoolDay(today - 12 * HOUR_MS);

describe('The last day counts to its end', () => {
    const addClass = (id: string, lastDay: number) =>
        setFirestoreDoc(`semesters/${SEMESTER}/classes`, id, {
            name: id,
            live: true,
            cost: 100,
            max_student_size: 12,
            instructors: [],
            students: [],
            start: new FirestoreTimestamp(new Date(today + 240 * HOUR_MS)),
            end: new FirestoreTimestamp(new Date(today + 480 * HOUR_MS)),
            registration_end_date: new FirestoreTimestamp(new Date(lastDay)),
        });
    const addMessage = (id: string, lastDay: number) =>
        setFirestoreDoc('config/enrollmentMessages/messages', id, {
            text: id,
            severity: 'info',
            active: true,
            startDate: null,
            endDate: new Date(lastDay).toISOString(),
            sortOrder: 0,
        });

    beforeAll(async () => {
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'activeSemester', { id: SEMESTER });
        await setFirestoreDoc('semesters', SEMESTER, { displayName: 'Term' });
        await addClass('today', today);
        await addClass('yesterday', yesterday);
        await addMessage('today', today);
        await addMessage('yesterday', yesterday);
    });
    afterAll(clearFirestoreEmulator);

    it('gives families the end of the day a class closes', async () => {
        const { data } = await callFunction<
            Array<string>,
            Record<string, { classes: Array<SemesterClass> }>
        >({ functionName: 'classesBySemester', data: [SEMESTER] });
        const ends = Object.fromEntries(
            data![SEMESTER].classes.map((c) => [c.id, c.registrationEndMs])
        );
        expect(ends).toEqual({
            today: endOfSchoolDay(today),
            yesterday: today - 1,
        });
    });

    it('still offers a class that closes today', async () => {
        const { data } = await callFunction<
            void,
            Record<string, { classes: Array<SemesterClass> }>
        >({ functionName: 'availableEnrollmentClasses' });
        expect(data![SEMESTER].classes.map(({ id }) => id)).toEqual(['today']);
    });

    it('still shows a message that ends today', async () => {
        const { data } = await callFunction<
            void,
            GetEnrollmentMessagesResponse
        >({ functionName: 'getEnrollmentMessages' });
        expect(data!.messages.map(({ id }) => id)).toEqual(['today']);
    });

    it('shows staff the day they picked, also after saving again', async () => {
        await clearAuthEmulator();
        const { uid, idToken } = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        await setFirestoreDoc('admins', uid, { userId: uid });
        const picked = new Date(today).toISOString();
        const lastDay = async () =>
            (
                await callFunction<
                    object,
                    { class: { registrationEndDate: string } }
                >({
                    functionName: 'getClassForEdit',
                    idToken,
                    data: { semesterId: SEMESTER, classId: 'today' },
                })
            ).data!.class;

        const opened = await lastDay();
        expect(opened.registrationEndDate).toBe(picked);
        const { status } = await callFunction({
            functionName: 'updateClass',
            idToken,
            data: {
                ...opened,
                live: false,
                semesterId: SEMESTER,
                classId: 'today',
            },
        });
        expect(status).toBe(200);
        expect((await lastDay()).registrationEndDate).toBe(picked);
    });
});
