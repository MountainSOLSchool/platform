import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreRef,
    FirestoreTimestamp,
    setFirestoreDoc,
} from '../utils';

const SEMESTER_ID = 'public-fields-semester';
const PLAIN_ID = 'plain-class';
const GROUPED_ID = 'grouped-class';
const STUDENT_ID = 'private-student-id';
/** Only on the instructor's own record; never meant for the class list. */
const PRIVATE_NOTE = 'private-instructor-note';

const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

const makeClass = (name: string) => ({
    name,
    description: 'About the class',
    live: true,
    cost: 100,
    payment_range_lowest: 60,
    payment_range_highest: 140,
    location: 'Room A',
    weekday: 'M',
    daily_times: '4:00 PM - 5:30 PM',
    class_type: 'Standard',
    grade_range_start: 2,
    grade_range_end: 5,
    thumbnailUrl: 'https://example.com/a.png',
    paused_for_enrollment: false,
    for_information_only: false,
    max_student_size: 12,
    instructors: [new FirestoreRef('teachers/teacher')],
    students: [new FirestoreRef(`students/${STUDENT_ID}`)],
    units: [new FirestoreRef('units/unit')],
    additional_options: [
        {
            id: 'early',
            description: 'Early drop-off',
            cost: 25,
            students: [new FirestoreRef(`students/${STUDENT_ID}`)],
        },
    ],
    start: daysFromNow(-1),
    end: daysFromNow(30),
    registration_end_date: daysFromNow(30),
});

const requests: Array<[string, string, unknown]> = [
    ['availableEnrollmentClasses', 'open classes', undefined],
    ['classesBySemester', 'a semester', [SEMESTER_ID]],
    ['classes', 'the active semester', undefined],
    ['classes', 'a semester', { query: { semesterId: SEMESTER_ID } }],
    [
        'classes',
        'chosen classes',
        { query: [{ id: PLAIN_ID, semesterId: SEMESTER_ID }] },
    ],
    [
        'classGroups',
        'a group',
        { query: [{ id: 'group', semesterId: SEMESTER_ID }] },
    ],
];

const ask = (functionName: string, data: unknown, idToken?: string) =>
    callFunction({ functionName, data, idToken });

describe('What the public class list says', () => {
    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('semesters', SEMESTER_ID, {
            displayName: 'Test',
        });
        await setFirestoreDoc('config', 'activeSemester', { id: SEMESTER_ID });
        await setFirestoreDoc('teachers', 'teacher', {
            first_name: 'Sam',
            last_name: 'Finch',
            notes: PRIVATE_NOTE,
        });
        const classes = `semesters/${SEMESTER_ID}/classes`;
        await setFirestoreDoc(classes, PLAIN_ID, makeClass('Plain Class'));
        await setFirestoreDoc(classes, GROUPED_ID, makeClass('Grouped Class'));
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/groups`, 'group', {
            name: 'Full Day',
            cost: 150,
            classIds: [GROUPED_ID],
            classes: [new FirestoreRef(`${classes}/${GROUPED_ID}`)],
        });
    });

    it.each(requests)(
        '%s (%s) has what families need and nothing private',
        async (functionName, _, data) => {
            const { status, raw } = await ask(functionName, data);
            const text = JSON.stringify(raw);
            expect(status).toBe(200);
            for (const wanted of [
                'About the class',
                'Early drop-off',
                '"firstName":"Sam"',
                '"enrolledCount":1',
                '"lowest":60',
                'example.com/a.png',
            ]) {
                expect(text).toContain(wanted);
            }
            expect(text).not.toContain(STUDENT_ID);
            expect(text).not.toContain(PRIVATE_NOTE);
        }
    );

    const semester = { query: { semesterId: SEMESTER_ID } };

    it('gives a signed-in parent no more than anyone else', async () => {
        const parent = await createTestUser('parent@test.com', 'password123');
        const { raw } = await ask('classes', semester, parent.idToken);
        expect(JSON.stringify(raw)).not.toContain(STUDENT_ID);
    });

    it('treats a bad token like no token', async () => {
        const { status, raw } = await ask('classes', semester, 'not-a-token');
        expect(status).toBe(200);
        expect(JSON.stringify(raw)).not.toContain(STUDENT_ID);
    });

    it('tells an admin who is in a class, to record completed units', async () => {
        const admin = await createTestUser('admin@test.com', 'password123');
        await setFirestoreDoc('admins', 'admin', {
            userId: admin.uid,
            email: admin.email,
        });
        const { data } = await callFunction<
            unknown,
            { classes: Array<{ studentIds?: Array<string> }> }
        >({
            functionName: 'classes',
            data: semester,
            idToken: admin.idToken,
        });
        expect(data?.classes.map(({ studentIds }) => studentIds)).toEqual([
            [STUDENT_ID],
            [STUDENT_ID],
        ]);
    });
});
