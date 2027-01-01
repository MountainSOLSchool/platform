import { test, expect, Page } from '@playwright/test';
import {
    getFirestoreDoc,
    listFirestoreCollection,
    setFirestoreDoc,
} from '../support/emulator';
import { BraintreeStub } from '../support/braintree-stub';
import { EnrollmentPage } from '../support/enrollment-page';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import {
    answerEverything,
    createUser,
    SEED,
    seedClass,
    seedSiblings,
} from '../support/seed';
import { E2E_USERS } from '../support/test-users';

const PASSWORD = 'E2eTester!1';
const CREEK = { id: 'e2e-pay-creek', name: 'E2E Creek Walk' };
const POND = { id: 'e2e-pay-pond', name: 'E2E Pond Life' };
const LAND = { id: 'e2e-pay-land', name: 'E2E Land Art' };

const enrollmentsOf = async (uid: string) =>
    (await listFirestoreCollection('enrollment'))
        .map(({ fields }) => fields)
        .filter((e) => e['userId'] === uid && e['checkoutId']);
const rosterOf = async (id: string) =>
    ((await getFirestoreDoc(`semesters/${SEED.semesterId}/classes/${id}`))?.[
        'students'
    ] ?? []) as Array<string>;

const receipt = (page: Page, child: string) =>
    page.getByRole('region', { name: child });
const enrollButton = (page: Page) =>
    page.getByRole('button', { name: 'Enroll', exact: true });

/** Two children who only have to choose classes, sign and pay. */
async function signIn(page: Page) {
    const email = `pay-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const children = await seedSiblings(uid);
    for (const id of Object.values(children)) await answerEverything(id);
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    return { email, uid, enroll, children };
}

async function pick(page: Page, enroll: NewEnrollmentPage, names: string[]) {
    await enroll.goto();
    for (const name of names) await enroll.add(name);
}

/** Up to the last page, with both children in every class picked. */
async function goToPay(page: Page, names: string[]) {
    const signedIn = await signIn(page);
    const { enroll } = signedIn;
    await pick(page, enroll, names);
    await page.goto('/enroll/who');
    await enroll.expectScreen("Who's going?");
    for (const child of ['Juniper Alder', 'Wren Alder']) {
        await page.getByRole('checkbox', { name: child }).click();
    }
    for (const name of names) {
        for (const child of ['Juniper', 'Wren']) {
            const isSaved = page.waitForResponse(/saveFamilyProgress/);
            await enroll.choose(name, child);
            await isSaved;
        }
    }
    await page.getByRole('button', { name: 'Continue' }).click();
    await enroll.expectScreen('Your details');
    await page.getByRole('link', { name: 'Next: permissions' }).click();
    await enroll.expectScreen('Permissions');
    await enroll.signPermissions('Robin Alder');
    await enroll.expectScreen('Review and pay');
    return signedIn;
}

test.describe('New enrollment: review and pay', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test.beforeEach(async () => {
        await seedClass(CREEK.id, { name: CREEK.name, cost: 0 });
        await seedClass(POND.id, { name: POND.name, cost: 0 });
        await seedClass(LAND.id, { name: LAND.name, cost: 100 });
    });
    // Off the list, so the class picker's own tests see what they expect.
    test.afterAll(async () => {
        for (const { id, name } of [CREEK, POND, LAND]) {
            await seedClass(id, { name, live: false });
        }
    });

    test('a parent enrolls two children in different classes at once', async ({
        page,
    }) => {
        const { uid, email, enroll, children } = await signIn(page);
        await pick(page, enroll, [CREEK.name, POND.name]);
        await page.goto('/enroll/who');
        await enroll.expectScreen("Who's going?");
        // One child takes everything; there's nothing to ask until there are two.
        await page.getByRole('checkbox', { name: 'Juniper Alder' }).click();
        await expect(page.getByText('Who is in each class?')).toHaveCount(0);
        await page.getByRole('checkbox', { name: 'Wren Alder' }).click();
        await enroll.choose(CREEK.name, 'Juniper');
        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByRole('alert')).toContainText(
            `Choose who is in ${POND.name}`
        );
        const isSaved = page.waitForResponse(
            (response) =>
                !!response.request().postData()?.includes(POND.id) &&
                /saveFamilyProgress/.test(response.url())
        );
        await enroll.choose(POND.name, 'Wren');
        await isSaved;

        await page.reload();
        await expect(
            enroll.person(CREEK.name).getByRole('button', { name: 'Juniper' })
        ).toHaveAttribute('aria-pressed', 'true');
        await page.getByRole('button', { name: 'Continue' }).click();
        await page.getByRole('link', { name: 'Next: permissions' }).click();
        await enroll.expectScreen('Permissions');
        await enroll.signPermissions('Robin Alder');

        await enroll.expectScreen('Review and pay');
        await expect(receipt(page, 'Juniper')).toContainText(CREEK.name);
        await expect(receipt(page, 'Juniper')).not.toContainText(POND.name);
        await expect(receipt(page, 'Wren')).toContainText(POND.name);
        await enrollButton(page).click();

        await enroll.expectScreen('Juniper and Wren are in!');
        await expect(page.getByText(email)).toBeVisible();
        // A mis-tap can be put right, and a low score can be explained.
        await page.getByRole('button', { name: '2', exact: true }).click();
        const send = page.getByRole('button', { name: 'Send', exact: true });
        await expect(send).toBeDisabled();
        await page.getByLabel('What made it hard?').fill('The link was slow');
        const wide = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(wide).toBeLessThanOrEqual(0);
        await send.click();
        await expect(page.getByText('Thank you for telling us')).toBeVisible();
        const comments = (await listFirestoreCollection('mail')).filter(
            ({ fields }) => fields['replyTo'] === email
        );
        expect(comments).toHaveLength(1);
        await page.getByRole('button', { name: '6', exact: true }).click();
        await expect(
            page.getByRole('button', { name: '6', exact: true })
        ).toHaveAttribute('aria-pressed', 'true');

        const saved = await enrollmentsOf(uid);
        expect(saved).toHaveLength(2);
        expect(saved).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    studentId: children.juniper,
                    status: 'enrolled',
                    classes: [{ id: CREEK.id, semesterId: SEED.semesterId }],
                }),
                expect.objectContaining({
                    studentId: children.wren,
                    classes: [{ id: POND.id, semesterId: SEED.semesterId }],
                }),
            ])
        );
        expect(await rosterOf(CREEK.id)).toHaveLength(1);

        // The basket is empty, so nobody pays for these again by accident.
        await page.goto('/enroll/pay');
        await expect(
            page.getByRole('heading', { name: 'Pick a class first' })
        ).toBeVisible();
    });

    test('an answer lost on the way back enrolls once, and trying again shows it', async ({
        page,
    }) => {
        const { uid, enroll } = await goToPay(page, [CREEK.name]);
        await page.route(/\/checkout$/, async (route) => {
            // The server does everything; the phone never hears about it.
            await route.fetch();
            await route.abort();
        });
        await enrollButton(page).click();
        const alert = page.getByRole('alert');
        await expect(alert).toBeFocused();
        await expect(alert).toContainText("can't tell if your payment");
        await expect(alert).toContainText("won't be charged twice");
        await page.unroute(/\/checkout$/);
        await enrollButton(page).click();
        await enroll.expectScreen('Juniper and Wren are in!');
        expect(await enrollmentsOf(uid)).toHaveLength(2);
        expect(await rosterOf(CREEK.id)).toHaveLength(2);
    });

    test('a class that fills up first is explained, and nobody is half enrolled', async ({
        page,
    }) => {
        const { uid } = await goToPay(page, [CREEK.name, POND.name]);
        await expect(enrollButton(page)).toBeEnabled();
        await seedClass(CREEK.id, {
            name: CREEK.name,
            cost: 0,
            max_student_size: 1,
        });
        await enrollButton(page).click();
        await expect(page.getByRole('alert')).toContainText(
            `${CREEK.name} only has 1 spot left`
        );
        await expect(page.getByRole('alert')).toContainText(
            "You haven't been charged"
        );
        expect(await enrollmentsOf(uid)).toEqual([]);
        expect(await rosterOf(POND.id)).toEqual([]);
    });

    test('a price that changed is shown before anyone pays it', async ({
        page,
    }) => {
        const { uid } = await goToPay(page, [CREEK.name]);
        await expect(enrollButton(page)).toBeEnabled();
        await seedClass(CREEK.id, { name: CREEK.name, cost: 30 });
        await enrollButton(page).click();
        await expect(page.getByRole('alert')).toContainText(
            'The price changed'
        );
        await expect(
            page.getByRole('button', { name: 'Pay $60' })
        ).toBeVisible();
        expect(await enrollmentsOf(uid)).toEqual([]);
    });

    test('totals, discount codes, and having to choose how to pay', async ({
        page,
    }) => {
        const { uid } = await goToPay(page, [LAND.name]);
        const pay = page.getByRole('button', { name: /^Pay \$/ });
        await expect(pay).toHaveText('Pay $200');
        await expect(receipt(page, 'Wren')).toContainText('For Wren$100');

        await page
            .getByRole('button', { name: 'I have a discount code' })
            .click();
        const apply = async (code: string) => {
            await page.getByLabel('Discount code').fill(code);
            await page.getByRole('button', { name: 'Apply' }).click();
        };
        await apply('nosuchcode');
        await expect(page.getByText("We can't find this code")).toBeVisible();
        await page
            .getByRole('button', { name: 'Remove code NOSUCHCODE' })
            .click();
        await apply(SEED.discountCode.toLowerCase());
        await expect(pay).toHaveText('Pay $180');
        await expect(receipt(page, 'Wren')).toContainText(
            `Code ${SEED.discountCode} -$10`
        );

        await page.reload();
        await expect(pay).toHaveText('Pay $180');
        await page.getByRole('link', { name: 'Change classes' }).click();
        await expect(page).toHaveURL(/\/enroll\/classes$/);
        await page.goBack();
        await expect(pay).toHaveText('Pay $180');

        await pay.click();
        await expect(page.getByRole('alert')).toContainText(
            'Choose how to pay'
        );
        expect(await enrollmentsOf(uid)).toEqual([]);
    });

    test('a declined card, then the saved one at a new price', async ({
        page,
    }) => {
        const braintree = new BraintreeStub();
        braintree.nonces = ['fake-processor-declined-visa-nonce'];
        await braintree.install(page);
        const { uid, enroll } = await goToPay(page, [LAND.name]);
        const alert = page.locator('.problems');
        const pay = page.getByRole('button', { name: /^Pay \$/ });
        await new EnrollmentPage(page).payWithSandboxCard();
        // Straight away, before Braintree is done with the card.
        await pay.click();
        await expect(alert).toContainText("Your payment didn't go through");
        expect(await enrollmentsOf(uid)).toEqual([]);

        const saved = page.getByRole('radio', { name: 'ending in 1111' });
        await expect(saved).not.toBeChecked();
        await pay.click();
        await expect(alert).toContainText("tap your card if it's shown");

        braintree.saved = [BraintreeStub.card('saved-card', '1111')];
        await seedClass(LAND.id, { name: LAND.name, cost: 110 });
        await saved.check();
        await pay.click();
        await expect(alert).toContainText('The price changed');
        await expect(pay).toHaveText('Pay $220');
        await saved.check();
        await pay.click();
        await enroll.expectScreen('Juniper and Wren are in!');
        expect(await enrollmentsOf(uid)).toHaveLength(2);
    });

    test('a family with the code pays by check, and staff see it arrive', async ({
        page,
        browser,
    }) => {
        await setFirestoreDoc('discounts', 'e2e-by-check', {
            code: 'E2EMAILIT',
            type: 'pay-by-check',
            active: true,
        });
        await setFirestoreDoc('config', 'checkInstructions', {
            payTo: 'Sample School',
            mailTo: 'PO Box 1\nSampletown, WV 00000',
        });
        const { uid, enroll } = await goToPay(page, [LAND.name]);
        await expect(
            page.getByRole('button', { name: 'Pay $200' })
        ).toBeVisible();
        await expect(page.getByText(/check for|by check/i)).toHaveCount(0);

        await page
            .getByRole('button', { name: 'I have a discount code' })
            .click();
        await page.getByLabel('Discount code').fill('e2emailit');
        await page.getByRole('button', { name: 'Apply' }).click();
        await expect(page.getByText('You can pay by check')).toBeVisible();
        const byCheck = page.getByRole('region', { name: 'Pay by check' });
        await expect(byCheck).toContainText('Send one check for $200 by');
        await expect(byCheck).toContainText('Sampletown, WV 00000');
        await enroll.expectFits('Review and pay');
        await page
            .getByRole('button', { name: 'Enroll and send a check' })
            .click();

        await enroll.expectScreen('Juniper and Wren are in!');
        await expect(
            page.getByRole('region', { name: 'Now send your check' })
        ).toContainText('Sample School');
        await enroll.expectFits('Done');
        expect(await enrollmentsOf(uid)).toEqual([
            expect.objectContaining({ finalCost: 100, transactionId: '' }),
            expect.objectContaining({ finalCost: 100, transactionId: '' }),
        ]);

        await page.getByRole('link', { name: 'See my enrollments' }).click();
        const payment = page.locator('sol-family-payment').first();
        await expect(payment).toContainText('$200');
        await expect(payment).toContainText('Check due');
        await payment.locator('summary').click();
        await expect(payment).toContainText("haven't received your check yet");
        await expect(payment).not.toContainText('Paid by check');

        const office = await browser.newContext({
            viewport: { width: 320, height: 700 },
        });
        const staff = await office.newPage();
        await new EnrollmentPage(staff).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await staff.goto('/admin');
        await staff
            .getByRole('navigation', { name: 'Staff' })
            .getByRole('button', { name: 'Menu' })
            .click();
        await staff.getByRole('button', { name: 'Money' }).click();
        await staff
            .getByRole('link', { name: 'Checks', exact: true })
            .last()
            .click();
        await expect(staff).toHaveURL(/\/admin\/checks$/);
        const card = staff
            .getByRole('group', { name: /^Check from / })
            .filter({ hasText: 'Juniper Alder' });
        await expect(card).toContainText('$200.00');
        await expect(card).toContainText(`Wren Alder: ${LAND.name}`);
        const problems = await staff.evaluate(() => [
            ...(document.documentElement.scrollWidth > window.innerWidth
                ? ['scrolls sideways']
                : []),
            ...[
                ...document.querySelectorAll<HTMLElement>(
                    'sol-checks :is(a, button)'
                ),
            ]
                .filter(
                    (element) => element.getBoundingClientRect().height < 43.5
                )
                .map((element) => `too small: ${element.textContent?.trim()}`),
        ]);
        expect(problems).toEqual([]);

        await card.getByRole('button', { name: 'Send reminder' }).click();
        await card.getByRole('button', { name: 'Yes, send it' }).click();
        await expect(card).toContainText('Last reminder sent');

        await card.getByRole('button', { name: 'Mark received' }).click();
        await card.getByLabel('Check number').fill('1042');
        await card
            .getByRole('button', { name: 'Save $200.00 as received' })
            .click();
        await expect(card).toHaveCount(0);
        await staff.getByRole('radio', { name: /^Received/ }).click();
        await expect(card).toContainText('check 1042');
        await expect(card).toContainText(
            `Recorded by ${E2E_USERS.admin.email}`
        );
        await office.close();
        await page.reload();
        await payment.locator('summary').click();
        await expect(payment).toContainText('Paid by check, received');
        await expect(payment).not.toContainText('Check due');
    });

    test('brothers and sisters in one class reach the discount together', async ({
        page,
    }) => {
        await seedClass(LAND.id, {
            name: LAND.name,
            cost: 100,
            class_type: SEED.bundleClassType,
        });
        const { enroll } = await signIn(page);
        await pick(page, enroll, [LAND.name]);
        const hint = page.getByText('Save 20% when you add 1 more');
        await expect(hint).toBeVisible();
        await page.goto('/enroll/who');
        await enroll.expectScreen("Who's going?");
        for (const child of ['Juniper Alder', 'Wren Alder']) {
            await page.getByRole('checkbox', { name: child }).click();
        }
        for (const child of ['Juniper', 'Wren']) {
            const isSaved = page.waitForResponse(
                (response) => !!response.request().postData()?.includes(LAND.id)
            );
            await enroll.choose(LAND.name, child);
            await isSaved;
        }
        await enroll.goto();
        await expect(enroll.card(LAND.name)).toBeVisible();
        await expect(page.getByText('1 class', { exact: true })).toBeVisible();
        await expect(hint).toHaveCount(0);

        await page.getByRole('button', { name: 'Continue' }).click();
        await enroll.expectScreen('Permissions');
        await enroll.signPermissions('Robin Alder');
        await enroll.expectScreen('Review and pay');
        await expect(receipt(page, 'Wren')).toContainText(
            '20% off 2 or more classes in your family'
        );
        await expect(
            page.getByRole('button', { name: 'Pay $160' })
        ).toBeVisible();
    });

    test('unfinished steps are pointed out in order', async ({ page }) => {
        const { enroll } = await signIn(page);
        const expectFirst = async (title: string) => {
            await page.goto('/enroll/pay');
            await expect(
                page.getByRole('heading', { name: title })
            ).toBeVisible();
        };
        await expectFirst('Pick a class first');
        await pick(page, enroll, [CREEK.name]);
        await expectFirst("Choose who's going");
        await page.getByRole('link', { name: "Choose who's going" }).click();
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await page.getByRole('checkbox', { name: 'Wren Alder' }).click();
        await isSaved;
        await expectFirst('Sign the permissions first');
        await page.getByRole('link', { name: 'Go to permissions' }).click();
        await enroll.expectScreen('Permissions');
    });

    for (const width of [320, 1280]) {
        test(`fits ${width}px`, async ({ page }) => {
            const { enroll } = await goToPay(page, [CREEK.name, POND.name]);
            await page.setViewportSize({ width, height: 844 });
            await page
                .getByRole('button', { name: 'I have a discount code' })
                .click();
            await expect(enrollButton(page)).toBeEnabled();
            await enroll.expectFits('Review and pay');
            await page.goto('/enroll/who');
            await expect(page.getByText('Who is in each class?')).toBeVisible();
            await enroll.expectFits("Who's going?");
            await page.goto('/enroll/pay');
            await enrollButton(page).click();
            await enroll.expectScreen('Juniper and Wren are in!');
            await enroll.expectFits('Done');
        });
    }
});
