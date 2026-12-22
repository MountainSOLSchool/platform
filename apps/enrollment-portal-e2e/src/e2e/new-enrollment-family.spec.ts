import { test, expect, Page } from '@playwright/test';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { createUser, seedSiblings } from '../support/seed';
import { getFirestoreDoc, listFirestoreCollection } from '../support/emulator';

const PASSWORD = 'E2eTester!1';

async function signIn(page: Page, { withChildren = false } = {}) {
    const email = `family-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const children = withChildren ? await seedSiblings(uid) : undefined;
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    await page.getByRole('link', { name: 'Continue' }).click();
    await enroll.expectScreen('Your details');
    return { email, uid, enroll, children };
}

const student = async (id: string) =>
    (await getFirestoreDoc(`students/${id}`)) ?? {};

test.describe('New enrollment: family details', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a new family goes through every screen once, typing nothing twice', async ({
        page,
    }) => {
        const { email, uid, enroll } = await signIn(page);
        await page.getByRole('link', { name: 'Next: About you' }).click();

        await enroll.expectScreen('About you');
        await expect(page.getByLabel('Email')).toHaveValue(email);
        await page.getByLabel('First name').fill('Robin');
        await page.getByLabel('Last name').fill('Alder');
        await page.getByLabel('Mobile phone').fill('3045550142');
        await enroll.save();

        await enroll.expectScreen('Home address');
        await page.getByLabel('Street address').fill('12 Sample St');
        await page.getByLabel('City').fill('Morgantown');
        await page.getByLabel('State').fill('WV');
        await page.getByLabel('ZIP code').fill('26505');
        await enroll.save();

        await enroll.expectScreen('Parents and guardians');
        const you = enroll.person('Parent or guardian 1');
        await expect(you.getByLabel('Full name')).toHaveValue('Robin Alder');
        await expect(you.getByLabel('Phone')).toHaveValue('(304) 555-0142');
        await expect(you.getByLabel('Email')).toHaveValue(email);
        await you.getByLabel('Relationship').fill('Mother');
        await enroll.save();

        await enroll.expectScreen("If we can't reach you");
        await enroll.fillPerson('Emergency contact 1', {
            'Full name': 'May Alder',
            'How do they know': 'Aunt',
            Phone: '3045550118',
        });
        await enroll.fillPerson('Emergency contact 2', {
            'Full name': 'Ben Finch',
            'How do they know': 'Neighbor',
            Phone: '3045550163',
        });
        await enroll.save();

        await enroll.expectScreen('Picking up');
        await page.getByLabel('Pickup code word').fill('heron');
        await page.getByRole('button', { name: 'May Alder' }).click();
        await expect(
            enroll.person('Pickup person 1').getByLabel('Phone')
        ).toHaveValue('(304) 555-0118');
        await enroll.save();

        await enroll.expectScreen('Doctor and insurance');
        await page.getByLabel("Doctor's name").fill('Dr. Sample');
        await page.getByLabel("Doctor's phone").fill('3045550190');
        await page.getByRole('button', { name: 'No', exact: true }).click();
        await enroll.save();

        await enroll.expectScreen('Your details');
        await expect(page.getByText("That's your family done.")).toBeVisible();
        await expect(page.getByText('No health insurance')).toBeVisible();
        expect(await getFirestoreDoc(`families/${uid}`)).toMatchObject({
            contact: { firstName: 'Robin', email, phone: '(304) 555-0142' },
            address: { street: '12 Sample St', zip: '26505' },
            guardians: [{ name: 'Robin Alder', relationship: 'Mother' }],
            emergencyContacts: [{ name: 'May Alder' }, { name: 'Ben Finch' }],
            pickup: { codeWord: 'heron', people: [{ name: 'May Alder' }] },
            doctor: { name: 'Dr. Sample' },
            insurance: { isInsured: false },
        });
    });

    test('a returning family sees what is on file, and a change reaches every child', async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        await expect(page.getByText("That's your family done.")).toBeVisible();
        await expect(page.getByText('12 Sample St')).toBeVisible();

        await page.getByRole('link', { name: 'Change: Home address' }).click();
        await enroll.expectScreen('Home address');
        await expect(page.getByLabel('City')).toHaveValue('Morgantown');
        await page.getByLabel('Street address').fill('9 New Rd');
        await enroll.save();
        await enroll.expectScreen('Your details');
        await expect(page.getByText('9 New Rd')).toBeVisible();

        for (const id of Object.values(children!)) {
            expect(await student(id)).toMatchObject({
                student_address: '9 New Rd',
                allergies: 'Bees',
                has_life_threatening_allergies: true,
            });
        }
    });

    test("a child's different pickup people are shown, and kept unless the parent chooses", async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        const pickupOf = async (id: string) =>
            (await student(id))['authorized_pick_up_contacts'];

        await page.goto('/enroll/details/pickup');
        await enroll.expectScreen('Picking up');
        const wren = enroll.person('Wren has different pickup details');
        await expect(wren).toContainText('Grandpa Joe');
        await expect(
            wren.getByRole('button', { name: "Keep Wren's" })
        ).toHaveAttribute('aria-pressed', 'true');
        await page.getByRole('button', { name: 'Ben Finch' }).click();
        await enroll.save();
        await enroll.expectScreen('Your details');
        expect(await pickupOf(children!.juniper)).toMatchObject([
            { first_name: 'Pat Rowan' },
            { first_name: 'Ben Finch' },
        ]);
        expect(await pickupOf(children!.wren)).toMatchObject([
            { first_name: 'Grandpa Joe' },
        ]);

        await page.goto('/enroll/details/pickup');
        await wren.getByRole('button', { name: 'Use the ones above' }).click();
        await enroll.save();
        await enroll.expectScreen('Your details');
        expect(await pickupOf(children!.wren)).toMatchObject([
            { first_name: 'Pat Rowan' },
            { first_name: 'Ben Finch' },
        ]);
    });

    test("changing the parent's phone changes it where they are a guardian", async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, { withChildren: true });
        await page.goto('/enroll/details/about-you');
        await enroll.expectScreen('About you');
        await page.getByLabel('Mobile phone').fill('304-555-0199');
        await enroll.save();
        await enroll.expectScreen('Your details');
        expect(await student(children!.wren)).toMatchObject({
            primary_phone: '(304) 555-0199',
            guardians: [
                { phone: '(304) 555-0199', resides_with_student: true },
            ],
        });
    });

    test('mistakes are explained on leaving a box, clear while typing, and are listed on continuing', async ({
        page,
    }) => {
        const { enroll } = await signIn(page);
        await page.goto('/enroll/details/about-you');
        await enroll.expectScreen('About you');
        const phone = page.getByLabel('Mobile phone');
        const explained = page.getByText('Enter a phone number with its area');

        await phone.pressSequentially('555');
        await expect(explained).toHaveCount(0);
        await phone.blur();
        await expect(explained).toBeVisible();
        await phone.fill('3045550142');
        await expect(explained).toHaveCount(0);

        await enroll.save();
        const summary = page.getByRole('alert');
        await expect(summary).toContainText('2 things to fix');
        await expect(summary).toBeFocused();
        await summary.getByRole('button', { name: /First name/ }).click();
        await expect(page.getByLabel('First name')).toBeFocused();
        await page.keyboard.type('Robin');
        await expect(summary).toContainText('One thing to fix');
    });

    test('a failed save keeps every answer', async ({ page }) => {
        const { enroll } = await signIn(page);
        await page.goto('/enroll/details/home');
        await enroll.expectScreen('Home address');
        await page.getByLabel('Street address').fill('12 Sample St');
        await page.getByLabel('City').fill('Morgantown');
        await page.getByLabel('State').fill('WV');
        await page.getByLabel('ZIP code').fill('26505');

        await page.route(/saveFamily/, (route) => route.abort());
        await enroll.save();
        await expect(page.getByRole('alert')).toContainText(
            "We couldn't save this"
        );
        await expect(page.getByLabel('City')).toHaveValue('Morgantown');
        await page.unroute(/saveFamily/);
        await enroll.save();
        await enroll.expectScreen('Parents and guardians');
    });

    test('coming back later continues where the parent stopped', async ({
        page,
    }) => {
        const { enroll } = await signIn(page);
        await page.goto('/enroll/details/home');
        await page.getByLabel('Street address').fill('12 Sample St');
        await page.getByLabel('City').fill('Morgantown');
        await page.getByLabel('State').fill('WV');
        await page.getByLabel('ZIP code').fill('26505');
        await enroll.save();
        await enroll.expectScreen('Parents and guardians');

        // Typed, not saved: still there after going back and forth.
        const name = page.getByLabel('Full name');
        await name.fill('Robin Alder');
        await page.goBack();
        await enroll.expectScreen('Home address');
        await page.goForward();
        await enroll.expectScreen('Parents and guardians');
        await expect(name).toHaveValue('Robin Alder');

        // Saved: still there after closing the page.
        await page.reload();
        await enroll.expectScreen('Parents and guardians');
        await page.goto('/enroll/details');
        await enroll.expectScreen('Your details');
        await expect(page.getByText('12 Sample St')).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Next: About you' })
        ).toBeVisible();
    });

    test('details that fail to load can be tried again', async ({ page }) => {
        const { enroll } = await signIn(page, { withChildren: true });
        await page.route(/getFamily/, (route) => route.abort());
        await page.goto('/enroll/details');
        await expect(
            page.getByText("We couldn't load your details")
        ).toBeVisible();
        await page.unroute(/getFamily/);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(page.getByText('12 Sample St')).toBeVisible();
        await enroll.expectScreen('Your details');
    });

    test('nothing typed is kept on the device', async ({ page }) => {
        const { enroll } = await signIn(page, { withChildren: true });
        await page.goto('/enroll/details/pickup');
        await enroll.expectScreen('Picking up');
        await page.getByLabel('Pickup code word').fill('private-word');
        await enroll.save();
        await enroll.expectScreen('Your details');
        const stored = await page.evaluate(
            () => JSON.stringify(localStorage) + JSON.stringify(sessionStorage)
        );
        expect(stored).not.toContain('private-word');
        expect(stored).not.toContain('Alder');
        expect(
            JSON.stringify(await listFirestoreCollection('families'))
        ).toContain('private-word');
    });

    for (const width of [320, 1280]) {
        test(`every screen fits ${width}px`, async ({ page }) => {
            const { enroll } = await signIn(page, { withChildren: true });
            await page.setViewportSize({ width, height: 844 });
            for (const [path, title] of [
                ['', 'Your details'],
                ['/about-you', 'About you'],
                ['/home', 'Home address'],
                ['/guardians', 'Parents and guardians'],
                ['/emergency', "If we can't reach you"],
                ['/pickup', 'Picking up'],
                ['/doctor', 'Doctor and insurance'],
            ]) {
                await page.goto(`/enroll/details${path}`);
                await enroll.expectScreen(title);
                const faults = await page.evaluate(() => ({
                    wide:
                        document.documentElement.scrollWidth -
                        window.innerWidth,
                    small: [
                        ...document.querySelectorAll(
                            'sol-enroll-shell button, sol-enroll-shell .page a, sol-enroll-shell .bar a'
                        ),
                    ]
                        .filter((e) => e.getBoundingClientRect().height < 44)
                        .map((e) => e.textContent?.trim()),
                    tinyBoxes: [
                        ...document.querySelectorAll('sol-enroll-shell input'),
                    ].filter(
                        (i) => parseFloat(getComputedStyle(i).fontSize) < 16
                    ).length,
                }));
                expect({ path, ...faults }).toEqual({
                    path,
                    wide: 0,
                    small: [],
                    tinyBoxes: 0,
                });
            }
        });
    }
});
