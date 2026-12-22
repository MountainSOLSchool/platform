import { test, expect, Page } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import {
    deleteFirestoreCollection,
    getFirestoreDoc,
    listFirestoreCollection,
    setFirestoreDoc,
} from '../support/emulator';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { createUser, seedSiblings } from '../support/seed';
import { E2E_USERS } from '../support/test-users';

const PASSWORD = 'E2eTester!1';
const MEDICAL = 'Medical Release and Permission to Treat';
const LIABILITY = 'Release of Liability and Hold Harmless';

/** Everything `seedSiblings` leaves for the parent to answer. */
const ANSWERED = {
    pronouns: 'she/her',
    tshirt_size: 'M',
    heightFeet: 4,
    heightInches: 0,
    weightPounds: 61,
    authorized_to_administer_meds: 'No',
    medical_notes: '',
    ok_sunscreen: true,
    ok_natural_bugspray: true,
    ok_deet_bugspray: false,
    ok_to_photograph: false,
    ok_use_name_photographs: false,
};

/** Signed in, with every question about Juniper answered. */
async function readyToSign(page: Page) {
    const email = `sign-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const children = await seedSiblings(uid);
    await setFirestoreDoc('students', children.juniper, {
        ...(await getFirestoreDoc(`students/${children.juniper}`)),
        ...ANSWERED,
    });
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    const isSaved = page.waitForResponse(/saveFamilyProgress/);
    await page.getByRole('checkbox', { name: 'Juniper Alder' }).click();
    await isSaved;
    return { email, uid, enroll, children };
}

const permission = (page: Page, name: string) =>
    page.getByRole('region', { name });
const agree = (page: Page, name: string) =>
    permission(page, name).getByRole('checkbox', {
        name: 'I have read this and agree',
    });
const sign = (page: Page) =>
    page.getByRole('button', { name: 'Sign and continue' }).click();

const signaturesBy = async (uid: string) =>
    (await listFirestoreCollection('signatures')).filter(
        ({ fields }) => fields['userId'] === uid
    );

async function signEverything(page: Page) {
    await agree(page, MEDICAL).click();
    await agree(page, LIABILITY).click();
    await page.getByLabel('Sign once by typing').fill('Robin Alder');
    await sign(page);
}

test.describe('New enrollment: permissions', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });
    test.afterEach(async () => {
        for (const id of ['medical', 'liability']) {
            await deleteFirestoreCollection(`permissions/${id}/versions`);
        }
    });

    test('a parent reads both permissions and signs once', async ({ page }) => {
        const { email, uid, enroll, children } = await readyToSign(page);
        await page.getByRole('button', { name: 'Continue' }).click();
        await enroll.expectScreen('Your details');
        await page.getByRole('link', { name: 'Next: permissions' }).click();
        await enroll.expectScreen('Permissions');
        await expect(page.getByText('Step 4 of 5: Permissions')).toBeVisible();

        const medical = permission(page, MEDICAL);
        await expect(medical).toContainText('We will always try to reach you');
        await expect(page.getByText('order injection')).toHaveCount(0);
        await medical
            .getByRole('button', { name: 'Read the full text' })
            .click();
        await expect(medical).toContainText(
            'order injection, anesthesia or surgery for the child'
        );
        await permission(page, LIABILITY)
            .getByRole('button', { name: 'Read the full text' })
            .click();
        await expect(permission(page, LIABILITY)).toContainText(
            'to the maximum extent permitted by West Virginia State law.'
        );

        await signEverything(page);
        const title = page.getByRole('heading', { name: 'Permissions signed' });
        await expect(title).toBeFocused();
        await expect(page.getByText(/Signed by Robin Alder on/)).toContainText(
            'for Juniper.'
        );
        await expect(page.getByText(email)).toBeVisible();

        const [signature, ...others] = await signaturesBy(uid);
        expect(others).toEqual([]);
        expect(signature.fields).toMatchObject({
            name: 'Robin Alder',
            childIds: [children.juniper],
            documents: [
                { id: 'medical', version: 1 },
                { id: 'liability', version: 1 },
            ],
        });
        const copies = (await listFirestoreCollection('mail')).filter(
            ({ fields }) => fields['to'] === email
        );
        expect(copies).toHaveLength(1);
        expect(copies[0].fields['message']).toMatchObject({
            text: expect.stringContaining('order injection, anesthesia'),
        });

        await page.reload();
        await enroll.expectScreen('Permissions signed');
    });

    test('nothing is agreed to for the parent, and what is missing is explained', async ({
        page,
    }) => {
        const { uid, enroll } = await readyToSign(page);
        await page.goto('/enroll/permissions');
        await enroll.expectScreen('Permissions');
        await expect(agree(page, MEDICAL)).not.toBeChecked();
        await expect(agree(page, LIABILITY)).not.toBeChecked();
        await expect(page.getByLabel('Sign once by typing')).toHaveValue('');
        await agree(page, MEDICAL).click();
        await page.getByLabel('Sign once by typing').fill('Robin');
        await sign(page);

        const summary = page.getByRole('alert');
        await expect(summary).toBeFocused();
        await expect(summary).toContainText('2 things to fix');
        await summary
            .getByRole('button', { name: `Read and agree: ${LIABILITY}` })
            .click();
        await expect(agree(page, LIABILITY)).toBeFocused();
        await page.keyboard.press('Space');
        await expect(agree(page, LIABILITY)).toBeChecked();
        await expect(summary).toContainText('One thing to fix');
        await summary
            .getByRole('button', { name: 'Type your first and last name' })
            .click();
        await expect(page.getByLabel('Sign once by typing')).toBeFocused();
        expect(await signaturesBy(uid)).toEqual([]);
    });

    test('unfinished details come first', async ({ page }) => {
        const { enroll } = await readyToSign(page);
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await page.getByRole('checkbox', { name: 'Wren Alder' }).click();
        await isSaved;
        await page.goto('/enroll/permissions');
        await enroll.expectScreen('Finish your details first');
        await page.getByRole('link', { name: 'Go to your details' }).click();
        await enroll.expectScreen('Your details');
        await expect(
            page.getByRole('link', { name: "Start: Wren's health" })
        ).toBeVisible();
    });

    test('a change to health details needs a new signature', async ({
        page,
    }) => {
        const { uid, enroll, children } = await readyToSign(page);
        await page.goto('/enroll/permissions');
        await enroll.expectScreen('Permissions');
        await signEverything(page);
        await enroll.expectScreen('Permissions signed');

        await page.goto(`/enroll/details/child/${children.juniper}/health`);
        await enroll.expectScreen("Juniper's health");
        await page
            .getByLabel('Allergies, and what to do')
            .fill('Bees and wasps');
        await enroll.save();
        await enroll.expectScreen('Your details');
        await page.getByRole('link', { name: 'Next: permissions' }).click();
        await expect(agree(page, MEDICAL)).not.toBeChecked();
        await signEverything(page);
        await enroll.expectScreen('Permissions signed');
        expect(await signaturesBy(uid)).toHaveLength(2);
    });

    test('wording that changes while the page is open has to be read again', async ({
        page,
    }) => {
        const { uid, enroll } = await readyToSign(page);
        await page.goto('/enroll/permissions');
        await enroll.expectScreen('Permissions');
        await expect(agree(page, MEDICAL)).toBeVisible();
        await setFirestoreDoc('permissions/medical/versions', '2', {
            id: 'medical',
            version: 2,
            title: 'Newer medical release',
            summary: ['Something else.'],
            text: 'Entirely new wording.',
        });
        await signEverything(page);

        await expect(page.getByRole('alert')).toContainText(
            'The wording changed while this page was open'
        );
        await expect(agree(page, 'Newer medical release')).not.toBeChecked();
        expect(await signaturesBy(uid)).toEqual([]);

        await agree(page, 'Newer medical release').click();
        await agree(page, LIABILITY).click();
        await sign(page);
        await enroll.expectScreen('Permissions signed');
        expect((await signaturesBy(uid))[0].fields).toMatchObject({
            documents: [
                { version: 2, text: 'Entirely new wording.' },
                { version: 1 },
            ],
        });
    });

    test('a lost connection keeps the page as it was, and trying again works', async ({
        page,
    }) => {
        const { uid, enroll } = await readyToSign(page);
        await page.goto('/enroll/permissions');
        await enroll.expectScreen('Permissions');
        await page.route(/signPermissions/, (route) => route.abort());
        await signEverything(page);
        await expect(page.getByRole('alert')).toContainText(
            "We couldn't save your signature"
        );
        await expect(agree(page, MEDICAL)).toBeChecked();
        await page.unroute(/signPermissions/);
        await sign(page);
        await enroll.expectScreen('Permissions signed');
        expect(await signaturesBy(uid)).toHaveLength(1);
    });

    for (const width of [320, 1280]) {
        test(`fits ${width}px`, async ({ page }) => {
            const { enroll } = await readyToSign(page);
            await page.setViewportSize({ width, height: 844 });
            await page.goto('/enroll/permissions');
            await enroll.expectScreen('Permissions');
            for (const name of [MEDICAL, LIABILITY]) {
                await permission(page, name)
                    .getByRole('button', { name: 'Read the full text' })
                    .click();
            }
            await sign(page);
            await expect(page.getByRole('alert')).toBeVisible();
            await enroll.expectFits('Permissions');
            await signEverything(page);
            await enroll.expectScreen('Permissions signed');
            await enroll.expectFits('Permissions signed');
        });
    }
});

test('an admin publishes new wording as a new version', async ({ page }) => {
    await new EnrollmentPage(page).loginStandalone(
        E2E_USERS.admin.email,
        E2E_USERS.admin.password
    );
    await page.goto('/admin/permissions');
    const form = page.getByRole('group', { name: MEDICAL });
    const publish = form.getByRole('button', { name: 'Publish new version' });
    await expect(form).toContainText('Version 1');
    await expect(publish).toBeDisabled();
    const other = page.getByRole('group', { name: LIABILITY });
    await other.getByLabel('Title').fill('Not published yet');
    await form.getByLabel('Full text').fill('');
    await publish.click();
    await expect(form.getByRole('alert')).toContainText('Fill in the title');
    await form.getByLabel('Full text').fill('First part.\n\nSecond part.');
    await publish.click();
    await expect(form.getByRole('alert')).toContainText('Publish version 2?');
    await form.getByRole('button', { name: 'Yes, publish' }).click();
    await expect(form).toContainText('Version 2, published');
    await expect(other.getByLabel('Title')).toHaveValue('Not published yet');
    await expect(publish).toBeDisabled();
    expect(
        await getFirestoreDoc('permissions/medical/versions/2')
    ).toMatchObject({
        version: 2,
        title: MEDICAL,
        text: 'First part.\n\nSecond part.',
    });
    await deleteFirestoreCollection('permissions/medical/versions');
});
