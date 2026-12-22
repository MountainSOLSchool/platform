import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    FirestoreTimestamp,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';

const SEMESTER_ID = 'public-data-semester';
const CLASS_ID = 'public-data-class';
const STUDENT_ID = 'privateStudentId';
const PRIVATE = [STUDENT_ID, 'PrivateLastName', 'private-teacher@test.com'];

const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

describe('Student data in public responses', () => {
    let parent: TestUser;

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        parent = await createTestUser('parent@test.com', 'password123');

        const student = new FirestoreRef(`students/${STUDENT_ID}`);
        await setFirestoreDoc('students', STUDENT_ID, {
            first_name: 'Juniper',
            last_name: 'PrivateLastName',
            birth_date: '2015-01-01',
            completed_units: [new FirestoreRef('units/unit-1')],
        });
        await setFirestoreDoc('teachers', 'teacher', {
            first_name: 'Robin',
            last_name: 'Teacher',
            email: 'private-teacher@test.com',
        });
        await setFirestoreDoc('config', 'activeSemester', { id: SEMESTER_ID });
        await setFirestoreDoc('semesters', SEMESTER_ID, { name: 'Test' });
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/classes`, CLASS_ID, {
            name: 'Creek Walk',
            description: '',
            live: true,
            cost: 50,
            location: '',
            weekday: 'M',
            daily_times: '',
            class_type: 'Standard',
            grade_range_start: 1,
            grade_range_end: 12,
            thumbnailUrl: '',
            instructors: [new FirestoreRef('teachers/teacher')],
            students: [student],
            additional_options: [
                {
                    id: 'inline-option',
                    description: 'Early drop-off',
                    cost: 5,
                    students: [student],
                },
            ],
            start: daysFromNow(-1),
            end: daysFromNow(30),
            registration_end_date: daysFromNow(30),
        });
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/groups`, 'group', {
            name: 'Full day',
            cost: 40,
            classIds: [CLASS_ID],
        });
        await setFirestoreDoc('enrollment', 'enrollment', {
            userId: parent.uid,
            studentId: STUDENT_ID,
            status: 'enrolled',
            classes: [{ id: CLASS_ID, semesterId: SEMESTER_ID }],
            timestamp: daysFromNow(-1),
        });
    });

    const classRef = { id: CLASS_ID, semesterId: SEMESTER_ID };

    it.each<[string, unknown]>([
        ['classes', undefined],
        ['classes', { query: { semesterId: SEMESTER_ID } }],
        ['classes', { query: [classRef] }],
        ['classesBySemester', [SEMESTER_ID]],
        ['classGroups', { query: [{ ...classRef, id: 'group' }] }],
        ['availableEnrollmentClasses', undefined],
    ])('%s %j shows the class but not who is in it', async (name, data) => {
        const { status, raw } = await callFunction({
            functionName: name,
            data,
            idToken: parent.idToken,
        });
        const body = JSON.stringify(raw);

        expect(status).toBe(200);
        expect(body).toContain('Creek Walk');
        expect(body).toContain('Robin');
        PRIVATE.forEach((value) => expect(body).not.toContain(value));
    });

    it('still gives admins the student IDs in a class', async () => {
        await setFirestoreDoc('admins', 'admin', { userId: parent.uid });
        const { data } = await callFunction<
            unknown,
            { classes: Array<{ studentIds: Array<string> }> }
        >({
            functionName: 'classes',
            data: { query: { semesterId: SEMESTER_ID } },
            idToken: parent.idToken,
        });
        expect(data?.classes[0].studentIds).toEqual([STUDENT_ID]);
    });

    describe('private link to a student units page', () => {
        const getLink = async () =>
            (
                await callFunction<
                    void,
                    { students: Array<{ unitLinkId: string }> }
                >({
                    functionName: 'myEnrolledStudents',
                    idToken: parent.idToken,
                })
            ).data!.students[0].unitLinkId;

        const open = (studentId: unknown) =>
            callFunction({
                functionName: 'getStudentCompletedUnits',
                data: { studentId },
            });

        it('gives the family one lasting link unrelated to the student ID', async () => {
            const link = await getLink();
            expect(link).toMatch(/^[\w-]{22}$/);
            expect(link).not.toContain(STUDENT_ID);
            expect(await getLink()).toBe(link);
            expect(await listFirestoreDocs('student_unit_links')).toHaveLength(
                1
            );
        });

        it('opens signed out and shows only a first name and units', async () => {
            const { status, data } = await open(await getLink());
            expect(status).toBe(200);
            expect(data).toEqual({
                student: { name: 'Juniper', completed_units: ['unit-1'] },
            });
        });

        it('does not open with the student ID', async () => {
            expect((await open(STUDENT_ID)).status).toBe(404);
        });

        it('gives admins the same link', async () => {
            await setFirestoreDoc('admins', 'admin', { userId: parent.uid });
            const { data } = await callFunction<
                unknown,
                { unitLinkId: string }
            >({
                functionName: 'getCompletedUnits',
                data: { studentId: STUDENT_ID },
                idToken: parent.idToken,
            });
            expect(data?.unitLinkId).toBe(await getLink());
        });

        it.each(['nobody', 'a/b/c', '', undefined, { id: STUDENT_ID }])(
            'finds nothing for %j',
            async (link) => {
                expect((await open(link)).status).toBe(404);
            }
        );
    });
});
