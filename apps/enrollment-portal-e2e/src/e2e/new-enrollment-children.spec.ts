import { test, expect, Page } from '@playwright/test';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { createUser, seedSiblings } from '../support/seed';
import { getFirestoreDoc, listFirestoreCollection } from '../support/emulator';

const PASSWORD = 'E2eTester!1';

async function signIn(page: Page, { withChildren = false } = {}) {
    const email = `children-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const children = withChildren
        ? await seedSiblings(uid)
        : { juniper: '', wren: '' };
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    return { email, uid, enroll, children };
}

const checkbox = (page: Page, name: string) =>
    page.getByRole('checkbox', { name });

async function addFern(page: Page, enroll: NewEnrollmentPage) {
    await page.getByRole('link', { name: /^Add a(nother)? child$/ }).click();
    await enroll.expectScreen('Add a child');
    await page.getByLabel('First name').fill('Fern');
    await page.getByLabel('Last name').fill('Alder');
    await enroll.fillBirthday('3', '9', '2018');
    await page.getByRole('button', { name: 'Add child' }).click();
    await enroll.expectScreen("Who's going?");
}

/** Every health answer, each different from a blank or a default. */
async function fillHealth(page: Page, enroll: NewEnrollmentPage) {
    await enroll.choose('have a life-threatening allergy', 'Yes');
    await page
        .getByLabel('Allergies, and what to do')
        .fill('Peanuts. EpiPen, then 911.');
    await page.getByRole('button', { name: 'Add a medication' }).click();
    await enroll.fillPerson('Medication 1', {
        'Medication name': 'EpiPen',
        Dosage: '0.15 mg',
        'Prescribing doctor': 'Dr. Sample',
    });
    await enroll.choose(
        'May staff help give',
        'Yes, staff may give the medication listed'
    );
    await page.getByLabel('Height, feet').fill('4');
    await page.getByLabel('Height, inches').fill('0');
    await page.getByLabel('Weight, pounds').fill('61.5');
    await page
        .getByLabel('Other health or medical notes')
        .fill('Wears glasses');
}

test.describe('New enrollment: children', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a new parent adds a child and answers everything about them', async ({
        page,
    }) => {
        const { uid, enroll } = await signIn(page);
        await addFern(page, enroll);
        await expect(checkbox(page, 'Fern Alder')).toBeChecked();
        await expect(page.getByText('Born March 9, 2018')).toBeVisible();
        await page.getByRole('button', { name: 'Continue' }).click();

        await enroll.expectScreen('Your details');
        await page.getByRole('link', { name: 'Start: About Fern' }).click();
        await enroll.expectScreen('About Fern');
        await expect(page.getByLabel('Year')).toHaveValue('2018');
        await page.getByLabel('Pronouns').fill('they/them');
        await page.getByLabel('School').fill('Sample Elementary');
        await enroll.choose('T-shirt size', 'S');
        await enroll.save();

        await enroll.expectScreen("Fern's health");
        await fillHealth(page, enroll);
        await enroll.save();

        await enroll.expectScreen('Fern outdoors and in photos');
        await enroll.choose('Sunscreen', 'Yes');
        await enroll.choose('Natural bug spray', 'Yes');
        await enroll.choose('DEET bug spray', 'No');
        await enroll.choose('May we use photos', 'Yes, without a name');
        await enroll.save();

        await enroll.expectScreen('Your details');
        await expect(page.getByText('Life-threatening allergy')).toBeVisible();
        await expect(
            page.getByText('Photos: yes, without a name')
        ).toBeVisible();

        const [fern] = await listFirestoreCollection(
            `families/${uid}/children`
        );
        expect(fern.fields).toMatchObject({
            details: {
                basics: { firstName: 'Fern', birthDate: '2018-03-09' },
                about: { pronouns: 'they/them', tshirtSize: 'S' },
                health: {
                    hasLifeThreateningAllergy: true,
                    allergies: 'Peanuts. EpiPen, then 911.',
                    medications: [
                        {
                            name: 'EpiPen',
                            dosage: '0.15 mg',
                            doctor: 'Dr. Sample',
                        },
                    ],
                    mayGiveMedication: true,
                    heightFeet: 4,
                    heightInches: 0,
                    weightPounds: 61.5,
                    medicalNotes: 'Wears glasses',
                },
                outdoors: {
                    sunscreen: true,
                    naturalBugSpray: true,
                    deetBugSpray: false,
                    photos: 'yesNoName',
                },
            },
        });
    });

    test('explaining a height mistake leaves the two boxes side by side', async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        await page.goto(`/enroll/details/child/${children.juniper}/health`);
        await enroll.expectScreen("Juniper's health");
        const box = (label: string) =>
            page.locator('mat-form-field', { has: page.getByLabel(label) });
        const gap = async () => {
            const feet = await box('Height, feet').boundingBox();
            const inches = await box('Height, inches').boundingBox();
            return Math.abs((feet?.y ?? 0) - (inches?.y ?? 999));
        };

        for (const width of [320, 390]) {
            await page.setViewportSize({ width, height: 844 });
            await page.getByLabel('Height, feet').fill('4');
            await page.getByLabel('Height, inches').fill('');
            await page.getByLabel('Weight, pounds').fill('60');
            expect(await gap()).toBeLessThan(1);

            await page.getByLabel('Height, inches').fill('50');
            await page.getByLabel('Weight, pounds').fill('9999');
            await page.getByLabel('Weight, pounds').blur();
            await expect(page.locator('.explained')).toHaveCount(2);
            expect(await gap()).toBeLessThan(1);
        }
    });

    test('another child can be added from the details page', async ({
        page,
    }) => {
        const { enroll } = await signIn(page, { withChildren: true });
        await page.goto('/enroll/who');
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await checkbox(page, 'Juniper Alder').click();
        await isSaved;
        await page.setViewportSize({ width: 320, height: 844 });
        await page.goto('/enroll/details');
        await enroll.expectScreen('Your details');
        await enroll.expectFits('Your details');
        await expect(page.getByText('For Juniper.')).toBeInViewport();
        for (const name of ['Someone else?', "Change who's going"]) {
            await page.getByRole('link', { name }).click();
            await enroll.expectScreen("Who's going?");
            await page.goBack();
        }
        await page.getByRole('link', { name: 'Add another child' }).click();
        await enroll.expectScreen('Add a child');
    });

    test("every health answer reaches an enrolled child's record", async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        await page.goto(`/enroll/details/child/${children.juniper}/health`);
        await enroll.expectScreen("Juniper's health");
        // What was on file is shown, and what never was isn't guessed.
        await expect(page.getByLabel('Allergies, and what to do')).toHaveValue(
            'Bees'
        );
        await expect(
            enroll
                .person('May staff help give')
                .locator('[aria-pressed="true"]')
        ).toHaveCount(0);

        await fillHealth(page, enroll);
        await enroll.choose(
            'May staff help give',
            "Juniper doesn't need medication"
        );
        await enroll.save();
        await enroll.expectScreen('Your details');
        expect(
            await getFirestoreDoc(`students/${children.juniper}`)
        ).toMatchObject({
            has_life_threatening_allergies: true,
            allergies: 'Peanuts. EpiPen, then 911.',
            medications: [
                { name: 'EpiPen', dosage: '0.15 mg', doctor: 'Dr. Sample' },
            ],
            authorized_to_administer_meds: 'No',
            heightFeet: 4,
            heightInches: 0,
            weightPounds: 61.5,
            medical_notes: 'Wears glasses',
            school: 'Sample Elementary',
            code_word: 'heron',
        });
        expect(
            await getFirestoreDoc(`students/${children.wren}`)
        ).toMatchObject({ allergies: 'Bees', medications: [] });
    });

    test('a returning parent chooses who is going, and only they are asked about', async ({
        page,
    }) => {
        const { enroll } = await signIn(page, { withChildren: true });
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByRole('alert')).toContainText(
            'Choose at least one child'
        );
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await checkbox(page, 'Wren Alder').click();
        await isSaved;
        await expect(checkbox(page, 'Wren Alder')).toBeChecked();
        await expect(checkbox(page, 'Juniper Alder')).not.toBeChecked();
        await page.getByRole('button', { name: 'Continue' }).click();
        await enroll.expectScreen('Your details');
        await expect(
            page.getByRole('link', { name: "Start: Wren's health" })
        ).toBeVisible();
        await expect(page.getByText("Juniper's health")).toHaveCount(0);

        await page.goto('/enroll/who');
        await expect(checkbox(page, 'Wren Alder')).toBeChecked();
    });

    test('living with each guardian is asked for each child', async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        await page.goto(`/enroll/details/child/${children.wren}/about`);
        await enroll.expectScreen('About Wren');
        await expect(
            enroll
                .person('Does Wren live with Robin Alder?')
                .getByRole('button', { name: 'Yes' })
        ).toHaveAttribute('aria-pressed', 'true');
        await enroll.choose('Does Wren live with Robin Alder?', 'No');
        await page.getByLabel('Pronouns').fill('he/him');
        await enroll.choose('T-shirt size', 'M');
        await enroll.save();
        await enroll.expectScreen('Your details');
        const livesWith = async (id: string) =>
            (await getFirestoreDoc(`students/${id}`))?.['guardians'];
        expect(await livesWith(children.wren)).toMatchObject([
            { first_name: 'Robin Alder', resides_with_student: false },
        ]);
        expect(await livesWith(children.juniper)).toMatchObject([
            { resides_with_student: true },
        ]);
    });

    test('a half-finished health screen survives closing the page, on any device', async ({
        page,
        browser,
    }) => {
        const { email, enroll, children } = await signIn(page, {
            withChildren: true,
        });
        const path = `/enroll/details/child/${children.juniper}/health`;
        await page.goto(path);
        await enroll.expectScreen("Juniper's health");
        await enroll.choose('have a life-threatening allergy', 'No');
        const isKept = page.waitForResponse(
            (response) =>
                /saveFamilyProgress/.test(response.url()) &&
                !!response.request().postData()?.includes('Half a no')
        );
        await page.getByLabel('Other health or medical').fill('Half a no');
        await isKept;
        const stored = await page.evaluate(
            () => JSON.stringify(localStorage) + JSON.stringify(sessionStorage)
        );
        expect(stored).not.toContain('Half a no');

        const other = await browser.newPage();
        const elsewhere = new NewEnrollmentPage(other);
        await elsewhere.goToSignIn();
        await elsewhere.signInWithPassword(email, PASSWORD);
        await elsewhere.expectSignedInAs(email);
        await other.goto(path);
        await elsewhere.expectScreen("Juniper's health");
        await expect(other.getByLabel('Other health or medical')).toHaveValue(
            'Half a no'
        );
        await expect(
            elsewhere
                .person('have a life-threatening allergy')
                .getByRole('button', { name: 'No', exact: true })
        ).toHaveAttribute('aria-pressed', 'true');
        await other.close();

        // Nothing unfinished touches the child's record.
        expect(
            await getFirestoreDoc(`students/${children.juniper}`)
        ).toMatchObject({ has_life_threatening_allergies: true });
    });

    test("a second child can copy a sibling's outdoors answers, but never health", async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        const open = async (child: string, screen: string) =>
            page.goto(`/enroll/details/child/${child}/${screen}`);
        await open(children.juniper, 'outdoors');
        await enroll.expectScreen('Juniper outdoors and in photos');
        await enroll.choose('Sunscreen', 'Yes');
        await enroll.choose('Natural bug spray', 'No');
        await enroll.choose('DEET bug spray', 'No');
        await enroll.choose('May we use photos', 'No');
        await enroll.save();
        await enroll.expectScreen('Your details');
        await open(children.juniper, 'health');
        await enroll.expectScreen("Juniper's health");
        await fillHealth(page, enroll);
        await enroll.save();
        await enroll.expectScreen('Your details');

        await open(children.wren, 'health');
        await enroll.expectScreen("Wren's health");
        await expect(page.getByRole('button', { name: /^Same/ })).toHaveCount(
            0
        );

        await open(children.wren, 'outdoors');
        await page
            .getByRole('button', { name: 'Same answers as Juniper' })
            .click();
        await enroll.save();
        await enroll.expectScreen('Your details');
        expect(
            await getFirestoreDoc(`students/${children.wren}`)
        ).toMatchObject({
            ok_sunscreen: true,
            ok_natural_bugspray: false,
            ok_deet_bugspray: false,
            ok_to_photograph: false,
            ok_use_name_photographs: false,
        });
    });

    test('a child added by mistake can be taken back', async ({ page }) => {
        const { uid, enroll } = await signIn(page, { withChildren: true });
        await addFern(page, enroll);
        await expect(
            page.getByRole('button', { name: 'Remove Juniper' })
        ).toHaveCount(0);
        await page.getByRole('button', { name: 'Remove Fern' }).click();
        await page.getByRole('button', { name: 'Yes, remove Fern' }).click();
        await expect(checkbox(page, 'Fern Alder')).toHaveCount(0);
        expect(
            await listFirestoreCollection(`families/${uid}/children`)
        ).toEqual([]);
    });

    test('mistakes in a birthday and in health answers are explained', async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        await page.goto('/enroll/who/add');
        await enroll.expectScreen('Add a child');
        await page.getByLabel('First name').fill('Fern');
        await enroll.fillBirthday('2', '30', '2018');
        await page.getByLabel('First name').focus();
        await expect(page.getByText('Enter a real date')).toBeVisible();
        await page.getByLabel('Day', { exact: true }).fill('28');
        await expect(page.getByText('Enter a real date')).toHaveCount(0);

        await page.goto(`/enroll/details/child/${children.wren}/health`);
        await enroll.expectScreen("Wren's health");
        await page.getByLabel('Weight, pounds').fill('6100');
        await enroll.save();
        const summary = page.getByRole('alert');
        await expect(summary).toBeFocused();
        await expect(summary).toContainText('4 things to fix');
        await expect(summary).toContainText('Weight, pounds: enter a number');
        await summary.getByRole('button', { name: /May staff help/ }).click();
        await expect(
            page.getByRole('button', { name: 'Yes, staff may give' })
        ).toBeFocused();
    });

    test("another family's child can't be opened", async ({ page }) => {
        const theirs = await seedSiblings(crypto.randomUUID());
        await signIn(page);
        await page.goto(`/enroll/details/child/${theirs.juniper}/health`);
        await expect(
            page.getByRole('heading', { name: "We can't find that page" })
        ).toBeVisible();
    });

    for (const width of [320, 1280]) {
        test(`every child screen fits ${width}px`, async ({ page }) => {
            const { enroll, children } = await signIn(page, {
                withChildren: true,
            });
            await page.setViewportSize({ width, height: 844 });
            const child = `/enroll/details/child/${children.juniper}`;
            for (const [path, title] of [
                ['/enroll/who', "Who's going?"],
                ['/enroll/who/add', 'Add a child'],
                [`${child}/about`, 'About Juniper'],
                [`${child}/health`, "Juniper's health"],
                [`${child}/outdoors`, 'Juniper outdoors and in photos'],
            ]) {
                await page.goto(path);
                await enroll.expectScreen(title);
                if (title.includes('health')) {
                    await page
                        .getByRole('button', { name: 'Add a medication' })
                        .click();
                }
                await enroll.expectFits(title);
            }
        });
    }
});
