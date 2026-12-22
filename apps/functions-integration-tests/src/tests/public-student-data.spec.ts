import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FAMILY,
    listFirestoreDocs,
    PRIVATE_VALUES,
    seedFamily,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';

const { semesterId, classId, groupId, studentId } = FAMILY;

describe('Student data in public responses', () => {
    let parent: TestUser;

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        parent = await createTestUser('parent@test.com', 'password123');

        await seedFamily(parent);
    });

    const classRef = { id: classId, semesterId };

    it.each<[string, unknown]>([
        ['classes', undefined],
        ['classes', { query: { semesterId } }],
        ['classes', { query: [classRef] }],
        ['classesBySemester', [semesterId]],
        ['classGroups', { query: [{ ...classRef, id: groupId }] }],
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
        PRIVATE_VALUES.forEach((value) => expect(body).not.toContain(value));
    });

    it('still gives admins the student IDs in a class', async () => {
        await setFirestoreDoc('admins', 'admin', { userId: parent.uid });
        const { data } = await callFunction<
            unknown,
            { classes: Array<{ studentIds: Array<string> }> }
        >({
            functionName: 'classes',
            data: { query: { semesterId } },
            idToken: parent.idToken,
        });
        expect(data?.classes[0].studentIds).toEqual([studentId]);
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

        const open = (link: unknown) =>
            callFunction({
                functionName: 'getStudentCompletedUnits',
                data: { studentId: link },
            });

        it('gives the family one lasting link unrelated to the student ID', async () => {
            const link = await getLink();
            expect(link).toMatch(/^[\w-]{22}$/);
            expect(link).not.toContain(studentId);
            expect(await getLink()).toBe(link);
            expect(await listFirestoreDocs('student_unit_links')).toHaveLength(
                1
            );
        });

        it('opens signed out and shows only a first name and units', async () => {
            const { status, data } = await open(await getLink());
            expect(status).toBe(200);
            expect(data).toEqual({
                student: {
                    name: 'Juniper',
                    completed_units: ['unit-1', 'repeatable-unit'],
                },
            });
        });

        it('does not open with the student ID', async () => {
            expect((await open(studentId)).status).toBe(404);
        });

        it('gives admins the same link', async () => {
            await setFirestoreDoc('admins', 'admin', { userId: parent.uid });
            const { data } = await callFunction<
                unknown,
                { unitLinkId: string }
            >({
                functionName: 'getCompletedUnits',
                data: { studentId },
                idToken: parent.idToken,
            });
            expect(data?.unitLinkId).toBe(await getLink());
        });

        it.each(['nobody', 'a/b/c', '', undefined, { id: studentId }])(
            'finds nothing for %j',
            async (link) => {
                expect((await open(link)).status).toBe(404);
            }
        );
    });
});
