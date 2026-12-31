import { devices, expect, Page, test } from '@playwright/test';
import { BraintreeStub } from '../support/braintree-stub';
import { EnrollmentPage } from '../support/enrollment-page';
import { createUser } from '../support/seed';

/**
 * Our card form with Braintree's real boxes in it. Only Braintree's account is
 * made up, so this needs no keys. The emulator decides if a payment is refused,
 * by the name of its nonce.
 */
const PASSWORD = 'E2eTester!1';
const DECLINED = 'fake-processor-declined-visa-nonce';

const donate = (page: Page) => page.getByRole('button', { name: 'Donate' });
const enterCard = (page: Page) => new EnrollmentPage(page).payWithSandboxCard();
const card = (page: Page, lastFour: string) =>
    page.getByRole('radio', { name: `ending in ${lastFour}` });
const box = (page: Page, name: string) =>
    page
        .frameLocator(`iframe[name="braintree-hosted-field-${name}"]`)
        .locator('input:not(.focus-intercept)')
        .first();
const sent = (page: Page, name: string) =>
    page
        .waitForRequest(
            (request) =>
                request.url().endsWith(`/api/${name}`) &&
                request.method() === 'POST'
        )
        .then((request) => request.postDataJSON().data);

async function fillInDonor(page: Page) {
    // The page fills in the email itself once it knows who's signed in.
    await expect(page.locator('sol-payment-collector')).toBeAttached();
    await page.getByLabel('Full name').fill('Robin Alder');
    await page.getByLabel('Email').fill('robin@example.com');
}

async function signIn(page: Page) {
    const email = `card-form-${crypto.randomUUID()}@e2e.mountainsol.test`;
    await createUser(email, PASSWORD);
    await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
}

test.describe('Card form', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    let braintree: BraintreeStub;
    test.beforeEach(async ({ page }) => {
        braintree = new BraintreeStub();
        await braintree.install(page);
    });

    test('a guest is declined, tries again, and can change the amount', async ({
        page,
    }) => {
        braintree.nonces = [DECLINED, 'second-card'];
        await page.goto('/make-donation');
        await fillInDonor(page);
        await expect(donate(page)).toBeDisabled();
        await enterCard(page);
        await expect(card(page, '1111')).toBeChecked();
        await donate(page).click();
        await expect(page.locator('.problem[role=alert]')).toBeVisible();

        // The first card's details are used up.
        await expect(card(page, '1111')).toHaveCount(0);
        await expect(donate(page)).toBeDisabled();
        await enterCard(page);
        await expect(card(page, '1111')).toBeChecked();
        await page.getByLabel('Or another amount').fill('42');
        const request = sent(page, 'donate');
        await donate(page).click();
        expect(await request).toMatchObject({
            amount: 42,
            paymentMethodNonce: 'second-card',
            paymentMethodType: 'CreditCard',
            deviceData: expect.stringContaining('correlation_id'),
        });
        await expect(page.getByText('went through')).toBeVisible();
        expect(braintree.savedOnTokenize).toEqual([false, false]);
    });

    test('a family saves a card, uses it again, and removes it', async ({
        page,
    }) => {
        braintree.saved = [BraintreeStub.card('old-card')];
        braintree.nonces = [DECLINED];
        await signIn(page);
        await page.goto('/make-donation');
        await fillInDonor(page);
        await expect(card(page, '4242')).not.toBeChecked();
        await enterCard(page);
        await expect(card(page, '1111')).toBeChecked();
        expect(braintree.savedOnTokenize).toEqual([true]);
        await donate(page).click();
        await expect(page.locator('.problem[role=alert]')).toBeVisible();

        // Both are there, and neither is picked for them.
        await expect(card(page, '1111')).not.toBeChecked();
        await expect(donate(page)).toBeDisabled();

        const remove = page.getByRole('button', {
            name: 'Remove Visa ending in 1111',
        });
        await remove.click();
        await page.getByRole('button', { name: 'Keep it' }).click();
        await expect(card(page, '1111')).toBeVisible();
        await remove.click();
        await page
            .getByRole('dialog')
            .getByRole('button', { name: 'Remove' })
            .click();
        await expect(card(page, '1111')).toHaveCount(0);
        await expect
            .poll(() => braintree.saved.map(({ nonce }) => nonce))
            .toEqual(['old-card']);

        await card(page, '4242').check();
        const request = sent(page, 'donate');
        await donate(page).click();
        expect(await request).toMatchObject({ paymentMethodNonce: 'old-card' });
        await expect(page.getByText('went through')).toBeVisible();
    });

    test('mistakes are explained beside the box, on a narrow phone', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 320, height: 640 });
        braintree.challenges = ['cvv', 'postal_code'];
        await page.goto('/make-donation');
        await fillInDonor(page);
        await box(page, 'number').fill('4111111111111112');
        await box(page, 'expirationDate').click();
        await expect(
            page.getByText("That card number isn't right.")
        ).toBeVisible();
        await expect(box(page, 'number')).toHaveAttribute(
            'aria-invalid',
            'true'
        );
        await box(page, 'cvv').fill('123');
        await expect(
            page.getByText('Enter the expiration date.')
        ).toBeVisible();
        const tooWide = await page.evaluate(
            () => document.documentElement.scrollWidth - window.innerWidth
        );
        expect(tooWide).toBeLessThanOrEqual(0);

        // American Express, which this made-up account doesn't take.
        await box(page, 'number').clear();
        await box(page, 'number').pressSequentially('378282246310005');
        await box(page, 'expirationDate').fill('1230');
        await expect(
            page.getByText("We can't take this kind of card.")
        ).toBeVisible();

        await box(page, 'number').clear();
        await box(page, 'number').pressSequentially('4111111111111111');
        await box(page, 'cvv').fill('123');
        await box(page, 'postalCode').pressSequentially('26505', {
            delay: 200,
        });
        expect(braintree.savedOnTokenize).toEqual([]);
        await page.getByLabel('Full name').click();
        await expect(card(page, '1111')).toBeChecked();
        await expect(donate(page)).toBeEnabled();
    });

    test('a payment by a guest', async ({ page }) => {
        await page.goto('/make-payment');
        await page
            .getByLabel('What is this payment for?')
            .selectOption({ label: 'Other service' });
        for (const [label, answer] of [
            ['Details', 'First aid class'],
            ['Amount', '40'],
            ['Full name', 'Robin Alder'],
            ['Email', 'robin@example.com'],
            ['Street address', '12 Sample St'],
            ['City', 'Morgantown'],
            ['State', 'WV'],
            ['ZIP', '26505'],
        ])
            await page.getByLabel(label, { exact: true }).fill(answer);
        await enterCard(page);
        await page.getByRole('button', { name: 'Submit payment' }).click();
        await expect(page.getByText('went through')).toBeVisible();
    });

    test('a medic class, after a declined card', async ({ page }) => {
        braintree.nonces = ['first', 'second'];
        await page.route(/getMedicClasses/, (route) =>
            route.fulfill({
                json: {
                    data: {
                        classes: [
                            {
                                id: 'first-aid',
                                name: 'Wilderness First Aid',
                                cost: 185,
                                enrolledCount: 0,
                                maxStudents: 12,
                            },
                        ],
                    },
                },
            })
        );
        await page.route(/enrollMedic/, (route) =>
            route.fulfill({
                json: {
                    data:
                        route.request().postDataJSON().data
                            .paymentMethodNonce === 'second'
                            ? { success: true, transactionId: 'e2e' }
                            : { success: false, error: 'Card declined.' },
                },
            })
        );
        await page.goto('/medic/sign-up');
        await page
            .getByRole('region', { name: 'Wilderness First Aid' })
            .getByRole('button')
            .click();
        await fillInDonor(page);
        const pay = page.getByRole('button', { name: /Sign up and pay/ });
        await enterCard(page);
        await pay.click();
        await expect(page.getByText('Card declined.')).toBeVisible();
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(pay).toBeDisabled();
        await enterCard(page);
        await pay.click();
        await expect(
            page.getByRole('heading', { name: "You're in!" })
        ).toBeVisible();
    });

    test('works from the keyboard', async ({ page }) => {
        await page.goto('/make-donation');
        await fillInDonor(page);
        // Set last, so the form is ready.
        await expect(box(page, 'expirationDate')).toHaveAttribute(
            'aria-required',
            'true'
        );
        await page.getByText('Card number', { exact: true }).click();
        await expect(box(page, 'number')).toBeFocused();
        await page.keyboard.type('4111111111111111');
        await page.keyboard.press('Tab');
        await expect(box(page, 'expirationDate')).toBeFocused();
        await page.keyboard.type('1230');
        await expect(card(page, '1111')).toBeChecked();
        await expect(card(page, '1111')).toBeFocused();
    });

    test('Venmo is left out when it is switched off', async ({ page }) => {
        braintree.hasVenmo = false;
        await page.goto('/donate-venmo');
        await expect(box(page, 'number')).toBeVisible();
        await expect(page.getByRole('radio')).toHaveCount(0);
    });

    test('Venmo waits for a tap on its own button', async ({ page }) => {
        await page.goto('/donate-venmo');
        await page.getByRole('radio', { name: 'Venmo' }).check();
        await expect(
            page.getByRole('button', { name: 'Continue with Venmo' })
        ).toBeEnabled({ timeout: 30_000 });
        await expect(donate(page)).toBeDisabled();
        // Nothing typed is lost by looking.
        await page.getByRole('radio', { name: 'Card' }).check();
        await expect(box(page, 'number')).toBeVisible();
    });

    for (const [what, url] of [
        ['Braintree', 'https://api.sandbox.braintreegateway.com/**'],
        ['the fraud check', 'https://c.paypal.com/**'],
    ] as const) {
        test(`says so when ${what} is blocked, and can try again`, async ({
            page,
        }) => {
            await page.route(url, (route) => route.abort());
            await page.goto('/donate-venmo');
            await expect(
                page.getByText("We couldn't load the ways to pay.")
            ).toBeVisible();
            await page.unroute(url);
            await braintree.install(page);
            await page.getByRole('button', { name: 'Try again' }).click();
            await expect(box(page, 'number')).toBeVisible();
        });
    }
});

test.describe('Card form, back from Venmo on a phone', () => {
    const { defaultBrowserType: _, ...pixel } = devices['Pixel 7'];
    test.use(pixel);

    test('the account is picked when the page loads again', async ({
        page,
    }) => {
        await new BraintreeStub().install(page);
        await page.goto(
            '/donate-venmo#venmoSuccess=1&paymentMethodNonce=venmo-nonce&username=robin'
        );
        await expect(page.getByText('Paying with Venmo as')).toContainText(
            'robin'
        );
        const request = sent(page, 'donateVenmo');
        await donate(page).click();
        expect(await request).toMatchObject({
            paymentMethodNonce: 'venmo-nonce',
        });
        await expect(page.getByText('went through')).toBeVisible();
    });
});
