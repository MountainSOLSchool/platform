import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    getFirestoreDoc,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';
import type { GetFamilyResponse } from '@sol/ts/firebase/api-types';

const SEMESTER_ID = 'student-access-semester';
const CLASS_ID = 'student-access-class';
const STUDENT_ID = 'student-access-student';

const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

const student = {
    first_name: 'Juniper',
    last_name: 'Sample',
    school: 'Original School',
    birth_date: '2015-01-01',
    emergency_contacts: [],
    authorized_pick_up_contacts: [],
    guardians: [],
    medications: [],
    last_reviewed_student_info_timestamp: new Date().toISOString(),
};

const studentForm = {
    id: STUDENT_ID,
    firstName: 'Juniper',
    lastName: 'Sample',
    birthdate: '2015-01-01',
    school: 'Changed School',
    contactEmail: 'someone@test.com',
    guardians: [],
    emergencyContacts: [],
    authorizedForPickup: [],
    medications: [],
};

/** Only a student's own family (or an admin) may read or change them. */
describe('Access to a student', () => {
    let parent: TestUser;
    let stranger: TestUser;

    const enrollmentsOf = async (userId: string) =>
        (await listFirestoreDocs('enrollment')).filter(
            ({ data }) => data['userId'] === userId
        );

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        parent = await createTestUser('parent@test.com', 'password123');
        stranger = await createTestUser('stranger@test.com', 'password123');

        await setFirestoreDoc('students', STUDENT_ID, student);
        await setFirestoreDoc('semesters', SEMESTER_ID, { name: 'Test' });
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/classes`, CLASS_ID, {
            name: 'Free Class',
            description: '',
            live: true,
            cost: 0,
            location: '',
            weekday: 'M',
            daily_times: '',
            class_type: 'Standard',
            grade_range_start: 1,
            grade_range_end: 12,
            thumbnailUrl: '',
            paused_for_enrollment: false,
            for_information_only: false,
            instructors: [],
            students: [],
            start: daysFromNow(-1),
            end: daysFromNow(30),
            registration_end_date: daysFromNow(30),
        });
        await setFirestoreDoc('enrollment', 'parents-enrollment', {
            userId: parent.uid,
            studentId: STUDENT_ID,
            status: 'enrolled',
            classes: [],
            finalCost: 10,
            timestamp: daysFromNow(-1),
        });
        await setFirestoreDoc('enrollment', 'strangers-enrollment', {
            userId: stranger.uid,
            studentId: 'another-student',
            status: 'enrolled',
            classes: [],
            timestamp: daysFromNow(-1),
        });
    });

    const enrollRequest = {
        selectedClasses: [{ id: CLASS_ID, semesterId: SEMESTER_ID }],
        student: studentForm,
        releaseSignatures: [],
        discountCodes: [],
        userCostsToSelectedClassIds: {},
        additionalOptionIdsByClassId: {},
        hasConfirmedAccuracy: true,
    };

    const requests: Array<[string, Record<string, unknown>]> = [
        ['enroll', enrollRequest],
        [
            'enrollAddendum',
            {
                originalEnrollmentId: 'strangers-enrollment',
                newClasses: [],
                newAdditionalOptionIdsByClassId: {},
                student: studentForm,
                releaseSignatures: [],
                discountCodes: [],
                userCostsToSelectedClassIds: {},
            },
        ],
        ['getMyStudent', { studentId: STUDENT_ID }],
        ['doesStudentInfoRequireReview', { studentId: STUDENT_ID }],
        ['updateEnrollmentDraft', { student: { id: STUDENT_ID } }],
    ];

    it.each(requests)(
        '%s refuses another family and changes nothing',
        async (functionName, data) => {
            const { status } = await callFunction({
                functionName,
                data,
                idToken: stranger.idToken,
            });
            expect(status).toBe(403);

            // Long enough for anything still running after the reply to land.
            await new Promise((resolve) => setTimeout(resolve, 2500));

            expect(
                (await getFirestoreDoc('students', STUDENT_ID))?.['school']
            ).toBe('Original School');
            expect(await enrollmentsOf(stranger.uid)).toHaveLength(1);
            expect(
                await getFirestoreDoc('enrollment_draft', stranger.uid)
            ).toBeUndefined();
        }
    );

    describe('after staff cancel the enrollment', () => {
        let admin: TestUser;

        const canSee = async ({ idToken }: TestUser) => {
            const { status } = await callFunction({
                functionName: 'getMyStudent',
                data: { studentId: STUDENT_ID },
                idToken,
            });
            const { data } = await callFunction<void, GetFamilyResponse>({
                functionName: 'getFamily',
                idToken,
            });
            const isListed = data!.children.some(({ id }) => id === STUDENT_ID);
            expect(status).toBe(isListed ? 200 : 403);
            return isListed;
        };
        const cancel = async (enrollmentId: string, choice: object = {}) => {
            const { status } = await callFunction({
                functionName: 'revokeEnrollment',
                data: { enrollmentId, ...choice },
                idToken: admin.idToken,
            });
            expect(status).toBe(200);
        };
        const alsoEnroll = (id: string, { uid }: TestUser, fields = {}) =>
            setFirestoreDoc('enrollment', id, {
                userId: uid,
                studentId: STUDENT_ID,
                status: 'enrolled',
                classes: [],
                finalCost: 10,
                timestamp: daysFromNow(-400),
                ...fields,
            });

        beforeEach(async () => {
            await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
            admin = await createTestUser('admin@test.com', 'password123');
            await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
            expect(await canSee(parent)).toBe(true);
        });

        it('the family keeps the child, and a stranger still sees nothing', async () => {
            await cancel('parents-enrollment');
            expect(await canSee(parent)).toBe(true);
            expect(await canSee(stranger)).toBe(false);
        });

        it('an account loses the child when staff say so', async () => {
            await cancel('parents-enrollment', { removesAccess: true });
            expect(await canSee(parent)).toBe(false);
        });

        it('that covers its other enrollments of the child, before and after', async () => {
            await alsoEnroll('older', parent);
            await cancel('parents-enrollment', { removesAccess: true });
            expect(await canSee(parent)).toBe(false);
            await cancel('older');
            expect(await canSee(parent)).toBe(false);
        });

        it('and leaves another account of the family alone', async () => {
            await alsoEnroll('by-the-other-parent', stranger);
            await cancel('parents-enrollment', { removesAccess: true });
            expect(await canSee(parent)).toBe(false);
            expect(await canSee(stranger)).toBe(true);
        });

        it('one cancelled before staff had the choice gives no access', async () => {
            await alsoEnroll('parents-enrollment', parent, {
                status: 'revoked',
            });
            expect(await canSee(parent)).toBe(false);
        });

        it.each(['pending', 'failed'])(
            'one that is %s gives no access either',
            async (status) => {
                await alsoEnroll('strangers-try', stranger, {
                    status,
                    childAccess: 'kept',
                });
                expect(await canSee(stranger)).toBe(false);
            }
        );
    });

    it('still lets the family enroll and update their own student', async () => {
        const { status } = await callFunction({
            functionName: 'enroll',
            data: enrollRequest,
            idToken: parent.idToken,
        });
        expect(status).toBe(200);
        expect(
            (await getFirestoreDoc('students', STUDENT_ID))?.['school']
        ).toBe('Changed School');
    });

    it('still lets an admin read any student', async () => {
        await setFirestoreDoc('admins', 'admin', {
            userId: stranger.uid,
            email: stranger.email,
        });
        const { status } = await callFunction({
            functionName: 'getMyStudent',
            data: { studentId: STUDENT_ID },
            idToken: stranger.idToken,
        });
        expect(status).toBe(200);
    });
});
