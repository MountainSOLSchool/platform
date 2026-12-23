import type { TestUser } from './auth-helper';
import {
    FirestoreRef,
    FirestoreTimestamp,
    setFirestoreDoc,
} from './firestore-helper';

export const FAMILY = {
    semesterId: 'family-semester',
    classId: 'family-class',
    groupId: 'family-group',
    enrollmentId: 'family-enrollment',
    studentId: 'privateStudentId',
} as const;

/** Values that must never reach anyone but this family and the school. */
export const PRIVATE_VALUES = [
    FAMILY.studentId,
    'PrivateLastName',
    'private-family@test.com',
    'private-teacher@test.com',
];

const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

/** A student enrolled by `parent` in an open class, with a draft in progress. */
export async function seedFamily(parent: TestUser): Promise<void> {
    const { semesterId, classId, groupId, enrollmentId, studentId } = FAMILY;
    const student = new FirestoreRef(`students/${studentId}`);

    await setFirestoreDoc('config', 'activeSemester', { id: semesterId });
    await setFirestoreDoc('semesters', semesterId, { name: 'Test' });
    await setFirestoreDoc('students', studentId, {
        first_name: 'Juniper',
        last_name: 'PrivateLastName',
        primary_email: 'private-family@test.com',
        birth_date: '2015-01-01',
        completed_units: [
            new FirestoreRef('units/unit-1'),
            {
                unit: new FirestoreRef('units/repeatable-unit'),
                recorded_date: '2026-01-01',
            },
        ],
    });
    await setFirestoreDoc('teachers', 'teacher', {
        first_name: 'Robin',
        last_name: 'Teacher',
        email: 'private-teacher@test.com',
    });
    const openClass = {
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
    };
    const classes = `semesters/${semesterId}/classes`;
    await setFirestoreDoc(classes, classId, openClass);
    // Classes in a group and on their own are sent by different code.
    await setFirestoreDoc(classes, `${classId}-ungrouped`, openClass);
    await setFirestoreDoc(`semesters/${semesterId}/groups`, groupId, {
        name: 'Full day',
        cost: 40,
        classIds: [classId],
    });
    await setFirestoreDoc('enrollment', enrollmentId, {
        userId: parent.uid,
        studentId,
        studentName: 'Juniper PrivateLastName',
        contactEmail: 'private-family@test.com',
        status: 'enrolled',
        classes: [{ id: classId, semesterId }],
        timestamp: daysFromNow(-1),
    });
    await setFirestoreDoc('enrollment_draft', parent.uid, {
        student: { id: studentId, lastName: 'PrivateLastName' },
    });
}
