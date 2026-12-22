import type {
    ChildDetails,
    PermissionDocument,
    PermissionWording,
} from '@sol/student/domain';
import type {
    GetFamilyResponse,
    GetPermissionsResponse,
    PublishPermissionResponse,
    RefusedAnswers,
} from '@sol/ts/firebase/api-types';
import {
    callFunction,
    clearAuthEmulator,
    clearFirestoreEmulator,
    createTestUser,
    EMULATOR_CONFIG,
    FirestoreTimestamp,
    getFunctionUrl,
    listFirestoreDocs,
    setFirestoreDoc,
} from '../utils';
import type { TestUser } from '../utils';
import { ADMIN_USER } from '../fixtures';

const FIRST = [
    { id: 'medical', version: 1 },
    { id: 'liability', version: 1 },
];
const health: ChildDetails['health'] = {
    hasLifeThreateningAllergy: false,
    allergies: '',
    medications: [],
    mayGiveMedication: false,
    heightFeet: 4,
    heightInches: 0,
    weightPounds: 61,
    medicalNotes: '',
};
const fern = { firstName: 'Fern', lastName: 'Alder', birthDate: '2018-03-09' };
const newWording: PermissionWording = {
    title: 'New medical release',
    summary: ['We will call you.'],
    text: 'Entirely <new> wording.\n\nIn two paragraphs.',
};
const timestamp = (day: string) =>
    new FirestoreTimestamp(new Date(`${day}T17:00:00.000Z`));

interface SignedCopy {
    to: string;
    message: { subject: string; text: string; html: string };
}

describe('Permissions', () => {
    let parent: TestUser;
    let admin: TestUser;

    const call = <T>(user: TestUser, functionName: string, data?: object) =>
        callFunction<object, T>({ functionName, idToken: user.idToken, data });
    const saveChild = async (data: object) =>
        (await call<GetFamilyResponse>(parent, 'saveChild', data)).data!;
    const sign = (data: object = {}) =>
        call<GetFamilyResponse & RefusedAnswers>(parent, 'signPermissions', {
            name: 'Robin Alder',
            childIds: ['juniper'],
            permissions: FIRST,
            ...data,
        });
    const signatureNow = async () =>
        (await call<GetFamilyResponse>(parent, 'getFamily')).data!.progress
            .signature;
    const publish = async (user: TestUser, data: object = {}) =>
        call<PublishPermissionResponse>(user, 'publishPermission', {
            replaces: FIRST[0],
            wording: newWording,
            ...data,
        });
    const list = async <T>(collection: string) =>
        (await listFirestoreDocs(collection)).map(({ data }) => data as T);
    const infoSheet = async (studentId: string) => {
        const response = await fetch(
            `${getFunctionUrl('studentInfoSheet')}?studentId=${studentId}`,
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
    const seedStudent = (id: string, enrollment: object = {}) =>
        Promise.all([
            setFirestoreDoc('students', id, {
                first_name: 'Juniper',
                last_name: 'Alder',
                birth_date: '2015-06-15T04:00:00.000Z',
                emergency_contacts: [],
                guardians: [],
            }),
            setFirestoreDoc('enrollment', `enrollment-${id}`, {
                userId: parent.uid,
                studentId: id,
                status: 'enrolled',
                classes: [],
                timestamp: timestamp('2024-03-01'),
                releaseSignatures: [
                    {
                        name: 'MEDICAL_RELEASE_FALL_2023',
                        signature: 'Robin Earlier',
                    },
                ],
                ...enrollment,
            }),
        ]);

    beforeEach(async () => {
        await clearAuthEmulator();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'newEnrollment', { isOpen: true });
        parent = await createTestUser('parent@test.com', 'password123');
        admin = await createTestUser(ADMIN_USER.email, ADMIN_USER.password);
        await setFirestoreDoc('admins', admin.uid, { userId: admin.uid });
        await seedStudent('juniper');
        await saveChild({ childId: 'juniper', changes: { health } });
    });

    describe('signing', () => {
        it('keeps every word, who signed, for whom and when, and emails a copy', async () => {
            const { children } = await saveChild({ changes: { basics: fern } });
            const { id: fernId } = children.find(({ isNew }) => isNew)!;
            await saveChild({ childId: fernId, changes: { health } });
            const { data: offered } = await call<GetPermissionsResponse>(
                parent,
                'getPermissions'
            );

            const before = Date.now();
            const { data } = await sign({
                name: ' Robin  Alder ',
                childIds: ['juniper', fernId],
            });
            expect(data?.progress.signature).toMatchObject({
                name: 'Robin Alder',
                childIds: ['juniper', fernId],
            });
            expect(await signatureNow()).toEqual(data?.progress.signature);

            const signatures = await list<{
                signedAt: string;
                documents: Array<PermissionDocument>;
            }>('signatures');
            expect(signatures).toHaveLength(1);
            expect(signatures[0]).toMatchObject({
                userId: parent.uid,
                email: 'parent@test.com',
                name: 'Robin Alder',
                children: [
                    { id: 'juniper', firstName: 'Juniper', lastName: 'Alder' },
                    { id: fernId, firstName: 'Fern', lastName: 'Alder' },
                ],
                documents: offered!.permissions,
            });
            expect(
                new Date(signatures[0].signedAt).getTime()
            ).toBeGreaterThanOrEqual(before - 1000);

            const [mail, ...others] = await list<SignedCopy>('mail');
            expect(others).toEqual([]);
            expect(mail.to).toBe('parent@test.com');
            expect(mail.message.subject).toBe(
                'Your signed permissions for Juniper Alder and Fern Alder'
            );
            for (const { text } of offered!.permissions) {
                expect(mail.message.text).toContain(text);
            }
            expect(mail.message.text).toContain('Signed by Robin Alder on');
        });

        it('happens once when the button is tapped twice', async () => {
            const answers = await Promise.all([sign(), sign()]);
            expect(answers.map(({ status }) => status)).toEqual([200, 200]);
            expect(await list('signatures')).toHaveLength(1);
            expect(await list('mail')).toHaveLength(1);
        });

        it.each([
            ['no name', { name: '' }, 'signature.name'],
            ['a first name only', { name: 'Robin' }, 'signature.name'],
            ['one permission', { permissions: [FIRST[0]] }, 'permissions'],
            ['no permissions', { permissions: undefined }, 'permissions'],
            [
                'wording that was never published',
                { permissions: [{ id: 'medical', version: 9 }, FIRST[1]] },
                'permissions',
            ],
        ])('refuses %s', async (_, data, field) => {
            const { data: answer } = await sign(data);
            expect(answer?.problems.map((problem) => problem.field)).toEqual([
                field,
            ]);
            expect(await list('signatures')).toEqual([]);
            expect(await list('mail')).toEqual([]);
        });

        it('refuses until the health questions are answered', async () => {
            const { children } = await saveChild({ changes: { basics: fern } });
            const { id } = children.find(({ isNew }) => isNew)!;
            const { data } = await sign({ childIds: ['juniper', id] });
            expect(data?.problems[0].field).toMatch(/^health\./);
            expect(await list('signatures')).toEqual([]);
        });

        it("refuses children who aren't the parent's, or no children", async () => {
            for (const childIds of [
                ['theirs'],
                ['juniper', 'theirs'],
                [],
                undefined,
            ]) {
                expect((await sign({ childIds })).status).toBe(403);
            }
            expect(await list('signatures')).toEqual([]);
        });
    });

    describe('short summaries, until they are approved', () => {
        /** Phrases from each summary that aren't in any full text. */
        const SUMMARY_PHRASES = [
            'always try to reach you first',
            'The health details you gave us are correct',
            'carry real risks',
            'give up claims against Mountain SOL',
            'your child may be removed',
            newWording.summary[0],
        ];
        const expectNoSummary = (value: unknown) => {
            const text = JSON.stringify(value);
            expect(
                SUMMARY_PHRASES.filter((phrase) => text.includes(phrase))
            ).toEqual([]);
        };

        it('reach neither the page, the signed record nor the emailed copy', async () => {
            const { data } = await call<GetPermissionsResponse>(
                parent,
                'getPermissions'
            );
            expect(data?.areSummariesApproved).toBe(false);
            expect(data?.permissions.map(({ summary }) => summary)).toEqual([
                [],
                [],
            ]);
            // The text itself is all there.
            expect(data?.permissions[1].text).toContain('simple negligence');
            await sign();
            for (const collection of ['signatures', 'mail']) {
                const saved = await list(collection);
                expect(saved).toHaveLength(1);
                expectNoSummary(saved);
            }
            expectNoSummary(data);
        });

        it("can't be added by publishing new wording", async () => {
            const { data } = await publish(admin);
            expectNoSummary(data);
            expectNoSummary(await list('permissions/medical/versions'));
            await sign({
                permissions: [{ id: 'medical', version: 2 }, FIRST[1]],
            });
            const signed = await list('signatures');
            expect(JSON.stringify(signed)).toContain('Entirely <new> wording');
            expectNoSummary([signed, await list('mail')]);
        });
    });

    describe('signing again', () => {
        beforeEach(async () => {
            await sign();
            expect(await signatureNow()).toBeDefined();
        });

        it("is needed when a child's health changes, but not for the same answers", async () => {
            await saveChild({ childId: 'juniper', changes: { health } });
            expect(await signatureNow()).toBeDefined();
            const { progress } = await saveChild({
                childId: 'juniper',
                changes: { health: { ...health, allergies: 'Bees' } },
            });
            expect(progress.signature).toBeUndefined();
            expect(await signatureNow()).toBeUndefined();
            await sign();
            expect(await signatureNow()).toBeDefined();
            expect(await list('signatures')).toHaveLength(2);
        });

        it('is needed when the wording changes, and the first signature keeps its own', async () => {
            await publish(admin);
            expect(await signatureNow()).toBeUndefined();
            const [first] = await list<{
                documents: Array<PermissionDocument>;
            }>('signatures');
            expect(first.documents[0]).toMatchObject({ version: 1 });
            expect(first.documents[0].text).toContain('good physical');

            const stale = await sign();
            expect(stale.data?.problems[0].field).toBe('permissions');
            await sign({
                permissions: [{ id: 'medical', version: 2 }, FIRST[1]],
            });
            expect(await signatureNow()).toBeDefined();
        });
    });

    describe('new wording', () => {
        it('is a new version, published by an admin', async () => {
            expect((await publish(parent)).status).toBe(403);
            const { data } = await publish(admin);
            expect(data).toMatchObject({
                published: {
                    ...newWording,
                    summary: [],
                    id: 'medical',
                    version: 2,
                },
            });
            const current = await call<GetPermissionsResponse>(
                parent,
                'getPermissions'
            );
            expect(
                current.data?.permissions.map(({ id, version }) => ({
                    id,
                    version,
                }))
            ).toEqual([{ id: 'medical', version: 2 }, FIRST[1]]);
        });

        it("doesn't overwrite wording someone else just published", async () => {
            const answers = await Promise.all([publish(admin), publish(admin)]);
            expect(
                answers.filter(({ data }) => data && 'published' in data)
            ).toHaveLength(1);
            expect(await list('permissions/medical/versions')).toHaveLength(1);
        });

        it.each([
            ['nothing', { wording: undefined }],
            ['a blank text', { wording: { ...newWording, text: ' ' } }],
            ['an unknown permission', { replaces: { id: 'x/y', version: 1 } }],
        ])('refuses %s', async (_, data) => {
            const { data: answer } = await publish(admin, data);
            expect(answer).toHaveProperty('problems');
        });
    });

    describe('on the info sheet', () => {
        const MISSING = 'No medical release signature on file';

        it('shows the wording that was signed, even after it changes', async () => {
            await sign();
            await publish(admin);
            const before = await infoSheet('juniper');
            expect(before).toContain('Robin Alder');
            expect(before).toContain('good physical and mental health');
            expect(before).not.toContain('New medical release');

            await sign({
                permissions: [{ id: 'medical', version: 2 }, FIRST[1]],
            });
            const after = await infoSheet('juniper');
            expect(after).toContain('New medical release');
            expect(after).toContain('Entirely &lt;new&gt; wording.');
            expect(after).not.toContain('good physical and mental health');
        });

        it('shows a signature from the current enrollment', async () => {
            const sheet = await infoSheet('juniper');
            expect(sheet).toContain('Robin Earlier');
            expect(sheet).toContain('March 1, 2024');
            expect(sheet).not.toContain(MISSING);
        });

        it('still shows it after classes are added, which nobody signs for', async () => {
            await setFirestoreDoc('enrollment', 'addendum', {
                userId: parent.uid,
                studentId: 'juniper',
                status: 'enrolled',
                enrollmentType: 'addendum',
                originalEnrollmentId: 'enrollment-juniper',
                classes: [],
                timestamp: timestamp('2024-04-01'),
            });
            const sheet = await infoSheet('juniper');
            expect(sheet).toContain('Robin Earlier');
            expect(sheet).not.toContain(MISSING);
        });

        it('warns when nobody signed', async () => {
            await seedStudent('unsigned', { releaseSignatures: [] });
            expect(await infoSheet('unsigned')).toContain(MISSING);
        });
    });
});
