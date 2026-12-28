import {
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    EMULATOR_CONFIG,
    FirestoreRef,
    FirestoreTimestamp,
    getFunctionUrl,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER } from '../fixtures';

const SEMESTER_ID = 'medication-semester';
const CLASS_ID = 'medication-class';
const STUDENT_ID = 'medication-student';

const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

/** Staff act on these documents, so they must say what the parent answered. */
describe('Permission to give medication, in staff documents', () => {
    let admin: TestUser;

    const getHtml = async (name: string, query: Record<string, string>) => {
        const response = await fetch(
            `${getFunctionUrl(name)}?${new URLSearchParams(query)}`,
            {
                headers: {
                    Origin: EMULATOR_CONFIG.origin,
                    Authorization: `Bearer ${admin.idToken}`,
                },
            }
        );
        expect(response.status).toBe(200);
        return ((await response.json()) as { data: { html: string } }).data
            .html;
    };

    const cells = (html: string, tag: string) =>
        [
            ...html.matchAll(
                new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g')
            ),
        ].map(([, content]) => content.trim());

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        admin = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await setFirestoreDoc(`semesters/${SEMESTER_ID}/classes`, CLASS_ID, {
            name: 'Wild Skills',
            description: 'Test',
            live: true,
            cost: 0,
            start: daysFromNow(30),
            end: daysFromNow(60),
            registration_end_date: daysFromNow(20),
            students: [new FirestoreRef(`students/${STUDENT_ID}`)],
        });
    });

    it.each([
        // What enrollment saves.
        { answer: 'Yes', isAuthorized: true },
        { answer: 'No', isAuthorized: false },
        // Older records.
        { answer: true, isAuthorized: true },
        { answer: false, isAuthorized: false },
        { answer: undefined, isAuthorized: false },
    ])(
        'is $isAuthorized when the saved answer is $answer',
        async ({ answer, isAuthorized }) => {
            await setFirestoreDoc('students', STUDENT_ID, {
                first_name: 'Juniper',
                last_name: 'Sample',
                birth_date: '2015-01-01',
                emergency_contacts: [],
                authorized_pick_up_contacts: [],
                guardians: [],
                medications: [
                    { name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. S' },
                ],
                ...(answer !== undefined && {
                    authorized_to_administer_meds: answer,
                }),
            });

            const report = await getHtml('studentHealth', {
                classId: CLASS_ID,
                semesterId: SEMESTER_ID,
            });
            const column = cells(report, 'th').indexOf(
                'Authorized to Administer Medication'
            );
            expect(column).toBeGreaterThan(-1);
            const reported = cells(report, 'td')[column];

            const sheet = await getHtml('studentInfoSheet', {
                studentId: STUDENT_ID,
            });
            expect(sheet).toContain('EpiPen');

            expect({
                report: reported,
                isOnSheet: sheet.includes(
                    'Authorized to administer medication'
                ),
            }).toEqual({
                report: isAuthorized ? 'Yes' : 'No',
                isOnSheet: isAuthorized,
            });
        }
    );

    it('still opens the emergency sheet when an old record is saved oddly', async () => {
        await setFirestoreDoc('students', STUDENT_ID, {
            first_name: 'Juniper',
            last_name: 'Sample',
            // Allergies were once a list, and this phone is a number.
            allergies: [
                {
                    name: '',
                    description: 'Bees & wasps',
                    response: 'EpiPen',
                    important: false,
                },
            ],
            guardians: [
                {
                    first_name: 'Robin',
                    last_name: 'Sample',
                    relationship: 'Parent',
                    phone: 3045550100,
                },
            ],
        });
        const sheet = await getHtml('studentInfoSheet', {
            studentId: STUDENT_ID,
        });
        expect(sheet).toContain('Bees &amp; wasps');
        expect(sheet).toContain('EpiPen');
        expect(sheet).not.toContain('[object');
        expect(sheet).toContain('tel:3045550100');
    });
});
