import type {
    CheckoutResponse,
    GetFamilyResponse,
} from '@sol/ts/firebase/api-types';
import {
    callFunction,
    childNamed,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    FirestoreTimestamp,
    listFirestoreDocs,
    setFirestoreDoc,
    setUpReadyFamily,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER } from '../fixtures';

const NOT_SIGNED = { refused: { reason: 'notSigned' } };
const inDays = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

describe('Adding a class later', () => {
    let parent: TestUser;
    let fern: string;

    const call = <T>(functionName: string, data?: object, user = parent) =>
        callFunction<object, T>({ functionName, idToken: user.idToken, data });
    const child = async () =>
        (await call<GetFamilyResponse>('getFamily')).data!.children[0];
    const sign = () =>
        call('signPermissions', {
            name: 'Robin Alder',
            childIds: [fern],
            permissions: [
                { id: 'medical', version: 1 },
                { id: 'liability', version: 1 },
            ],
        });
    const take = async (id: string, semesterId = 'winter') =>
        (
            await call<CheckoutResponse>('checkout', {
                checkoutId: `add-${crypto.randomUUID()}`,
                children: [
                    {
                        childId: fern,
                        classes: [{ id, semesterId, optionIds: [] }],
                    },
                ],
                discountCodes: [],
                expectedTotal: 0,
            })
        ).data;

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        await setFirestoreDoc('config', 'activeSemester', { id: 'winter' });
        for (const [semesterId, id] of [
            ['winter', 'creek'],
            ['winter', 'pond'],
            ['winter', 'land'],
            ['spring', 'birds'],
            ['spring', 'frogs'],
        ]) {
            await setFirestoreDoc('semesters', semesterId, {
                displayName: semesterId,
            });
            await setFirestoreDoc(`semesters/${semesterId}/classes`, id, {
                name: id,
                live: true,
                cost: 0,
                students: [],
                instructors: [],
                start: inDays(10),
                end: inDays(40),
                registration_end_date: inDays(9),
            });
        }
        parent = await createTestUser('parent@test.com', 'password123');
        [fern] = await setUpReadyFamily(parent, ['Fern']);
        expect(await take('creek')).toHaveProperty('enrolled');
    });

    it('needs no new signature in the same semester', async () => {
        expect(await child()).toMatchObject({
            enrolledClassIds: ['creek'],
            signedSemesterIds: ['winter'],
        });
        expect(await take('pond')).toHaveProperty('enrolled');
        // Nor the time after that.
        expect(await take('land')).toHaveProperty('enrolled');
        expect(await listFirestoreDocs('signatures')).toHaveLength(1);
        expect((await child()).enrolledClassIds.sort()).toEqual([
            'creek',
            'land',
            'pond',
        ]);
    });

    it('needs one for another semester, and then covers both', async () => {
        expect(await take('birds', 'spring')).toEqual(NOT_SIGNED);
        await sign();
        expect(await take('birds', 'spring')).toHaveProperty('enrolled');
        expect(await take('frogs', 'spring')).toHaveProperty('enrolled');
        expect(await take('pond')).toHaveProperty('enrolled');
        expect(await listFirestoreDocs('signatures')).toHaveLength(2);
    });

    it("needs one after the child's health details change", async () => {
        const { health } = childNamed('Fern');
        const save = (allergies: string) =>
            call('saveChild', {
                childId: fern,
                changes: { health: { ...health, allergies } },
            });
        await save('Wasps');
        expect((await child()).signedSemesterIds).toEqual([]);
        expect(await take('pond')).toEqual(NOT_SIGNED);
        await sign();
        expect(await take('pond')).toHaveProperty('enrolled');
    });

    it('needs one after the wording changes', async () => {
        const admin = await createTestUser(
            ADMIN_USER.email,
            ADMIN_USER.password
        );
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await call(
            'publishPermission',
            {
                replaces: { id: 'medical', version: 1 },
                wording: { title: 'New', summary: ['New.'], text: 'New.' },
            },
            admin
        );
        expect(await take('pond')).toEqual(NOT_SIGNED);
    });

    it('is offered in the confirmation email, only while the new enrollment is on', async () => {
        // By enrollment: another test's email can still be on its way.
        const emailFor = async (enrollmentId: string) => {
            for (let attempt = 0; attempt < 40; attempt++) {
                const email = (await listFirestoreDocs('mail'))
                    .map(
                        ({ data }) =>
                            data['message'] as {
                                messageId?: string;
                                text: string;
                            }
                    )
                    .find(({ messageId }) =>
                        messageId?.includes(`enrollment-${enrollmentId}.`)
                    );
                if (email) return email.text;
                await new Promise((done) => setTimeout(done, 500));
            }
            throw new Error('The confirmation never arrived');
        };
        const link = `http://localhost:4200/enroll/add/${fern}`;
        const [enrollment] = await listFirestoreDocs('enrollment');
        expect(await emailFor(enrollment.id)).toContain(link);

        await setFirestoreDoc('config', 'newEnrollment', { isOpen: false });
        await setFirestoreDoc('enrollment', 'from-the-current-page', {
            userId: parent.uid,
            studentId: fern,
            studentName: 'Fern Alder',
            contactEmail: 'parent@test.com',
            finalCost: 0,
            discounts: [],
            discountIds: [],
            classes: [{ id: 'pond', semesterId: 'winter' }],
            additionalOptionIdsByClassId: {},
            status: 'enrolled',
            timestamp: inDays(0),
        });
        const email = await emailFor('from-the-current-page');
        expect(email).toContain('Fern Alder');
        expect(email).not.toContain('/enroll/add/');
    });
});
