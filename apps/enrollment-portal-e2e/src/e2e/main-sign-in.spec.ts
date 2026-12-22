import { test, expect, Page } from '@playwright/test';
import { latestSignInLink, signInTestUser } from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import {
    clearEnrollmentDrafts,
    createUser,
    SEED,
    seedSiblings,
} from '../support/seed';

const PASSWORD = 'E2eTester!1';
const newEmail = () => `main-${crypto.randomUUID()}@e2e.mountainsol.test`;
const signInHeading = (page: Page) =>
    page.getByRole('heading', { name: 'Sign in', exact: true });

test.describe('Main sign-in page', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('an emailed link goes back to the page they wanted, even in another browser', async ({
        page,
        browser,
    }) => {
        const email = newEmail();
        const { uid } = await createUser(email, PASSWORD);
        await seedSiblings(uid);
        await page.goto('/account/students');
        await expect(signInHeading(page)).toBeVisible();
        await new NewEnrollmentPage(page).askForLink(email);
        const link = await latestSignInLink(email);

        const otherDevice = await browser.newContext();
        const other = await otherDevice.newPage();
        await other.goto(link);
        await other.getByLabel('Email').fill(email);
        await other.getByRole('button', { name: 'Sign in' }).click();
        await expect(other).toHaveURL(/\/account\/students$/);
        await expect(other.getByText('Juniper').first()).toBeVisible();
        await otherDevice.close();
        expect((await signInTestUser(email, PASSWORD)).uid).toBe(uid);
    });

    test('a password still works, and so does the old address for new accounts', async ({
        page,
    }) => {
        const email = newEmail();
        await createUser(email, PASSWORD);
        await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
        await page.goto('/account/manage');
        await expect(page.getByText(email)).toBeVisible();
        // Nothing to do here once signed in.
        await page.goto('/user/create');
        await expect(page).not.toHaveURL(/\/user\//);
    });

    test('a wrong password is explained in words', async ({ page }) => {
        await page.goto('/user/login');
        await new NewEnrollmentPage(page).signInWithPassword(
            newEmail(),
            'not-this'
        );
        await expect(page.getByRole('alert')).toContainText("don't match");
    });

    test('a new account is asked about before going on', async ({ page }) => {
        const email = newEmail();
        await page.goto('/user/create');
        await new NewEnrollmentPage(page).askForLink(email);
        await page.goto(await latestSignInLink(email));
        await new NewEnrollmentPage(page).expectAskedIfNew(email);
        await page.getByRole('button', { name: "Yes, I'm new" }).click();
        await expect(page).not.toHaveURL(/\/user\//);
        await expect(
            page.getByRole('button', { name: 'Account menu' })
        ).toBeVisible();
    });

    test('a link to somewhere else is ignored', async ({ page }) => {
        const email = newEmail();
        await createUser(email, PASSWORD);
        await page.goto('/user/login?next=https://elsewhere.test/');
        await new NewEnrollmentPage(page).signInWithPassword(email, PASSWORD);
        await expect(page).toHaveURL(/localhost:4200\/classes\/enrollment/);
    });

    test('Google can be connected, and a password link is sent once', async ({
        page,
    }) => {
        const email = newEmail();
        await createUser(email, PASSWORD);
        await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
        await page.goto('/account/manage');
        let sent = 0;
        page.on('request', (request) => {
            if (/sendOobCode/.test(request.url())) sent++;
        });
        await page
            .getByRole('button', { name: 'Email me a password link' })
            .click();
        await expect(page.getByText('We sent the link to')).toBeVisible();
        // Signing in again used to send another.
        await new NewEnrollmentPage(page).chooseGoogleAccount(
            'Connect Google',
            newEmail()
        );
        await expect(page.getByText('Google is connected')).toBeVisible();
        expect(sent).toBe(1);
    });

    test('fits a small phone', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 844 });
        await page.goto('/user/login');
        await expect(signInHeading(page)).toBeVisible();
        const wide = () =>
            page.evaluate(
                () => document.documentElement.scrollWidth - window.innerWidth
            );
        expect(await wide()).toBeLessThanOrEqual(0);
        for (const button of await page
            .locator('sol-sign-in-form button')
            .all()) {
            expect((await button.boundingBox())?.height).toBeGreaterThan(43);
        }
    });
});

test.describe('Signing in during the current enrollment', () => {
    test.beforeEach(clearEnrollmentDrafts);

    test('by emailed link: the first tab carries on with its classes', async ({
        page,
        context,
    }) => {
        const email = newEmail();
        await createUser(email, PASSWORD);
        const flow = new EnrollmentPage(page);
        await flow.goto();
        await flow.selectClassByName(SEED.freeClassName);
        await flow.continue();
        await new NewEnrollmentPage(page).askForLink(email);
        await expect(
            page.getByText('then come back to this tab')
        ).toBeVisible();

        const tab = await context.newPage();
        await tab.goto(await latestSignInLink(email));
        await expect(
            tab.getByText('Go back to the tab where you were enrolling')
        ).toBeVisible();
        await tab.close();

        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page.getByText('Thank you for signing in')).toBeVisible();
        await flow.continue();
        await flow.chooseNewStudent();
    });

    test('by emailed link: a new account is asked about in the first tab too', async ({
        page,
        context,
    }) => {
        const email = newEmail();
        const flow = new EnrollmentPage(page);
        await flow.goto();
        await flow.selectClassByName(SEED.freeClassName);
        await flow.continue();
        const signIn = new NewEnrollmentPage(page);
        await signIn.askForLink(email);

        const tab = await context.newPage();
        await tab.goto(await latestSignInLink(email));
        await new NewEnrollmentPage(tab).expectAskedIfNew(email);

        // Left unanswered there.
        await page.getByRole('button', { name: 'Continue' }).click();
        await signIn.expectAskedIfNew(email);
        await page.getByRole('button', { name: "Yes, I'm new" }).click();
        await expect(page.getByText('Thank you for signing in')).toBeVisible();
    });

    test("with a Google account we don't know, it asks before starting a new one", async ({
        page,
    }) => {
        const flow = new EnrollmentPage(page);
        await flow.goto();
        await flow.selectClassByName(SEED.freeClassName);
        await flow.continue();
        const email = newEmail();
        const signIn = new NewEnrollmentPage(page);
        await signIn.chooseGoogleAccount('Continue with Google', email);
        await signIn.expectAskedIfNew(email);
        await page
            .getByRole('button', { name: "No, I've enrolled before" })
            .click();
        await expect(page.getByText('Welcome back.')).toBeVisible();
        await expect(page.getByText('Thank you for signing in')).toHaveCount(0);
    });
});
