import { test, expect, Page } from '@playwright/test';
import { latestSignInLink } from '../support/emulator';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { createUser, seedAdmin, switchNewEnrollment } from '../support/seed';

const PASSWORD = 'E2eTester!1';
const CURRENT = /\/classes\/enrollment/;

const newEmail = () => `switch-${crypto.randomUUID()}@e2e.mountainsol.test`;

async function signIn(page: Page, email: string) {
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    return enroll;
}

test.describe('New enrollment, switched off', () => {
    test.beforeEach(() => switchNewEnrollment(false));
    test.afterEach(() => switchNewEnrollment(true));

    test('sends visitors to the current enrollment from every step', async ({
        page,
    }) => {
        for (const step of [
            '',
            '/classes',
            '/who',
            '/details/you',
            '/permissions',
        ]) {
            await page.goto(`/enroll${step}`);
            await expect(page).toHaveURL(CURRENT);
        }
    });

    test('sends a parent there after signing in', async ({ page }) => {
        const email = newEmail();
        await createUser(email, PASSWORD);
        await signIn(page, email);
        await expect(page).toHaveURL(CURRENT);
        await page.goto('/enroll/details');
        await expect(page).toHaveURL(CURRENT);
    });

    test('an emailed link still signs a parent in', async ({ page }) => {
        const email = newEmail();
        await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        await enroll.askForLink(email);
        await page.goto(await latestSignInLink(email));
        await expect(page).toHaveURL(CURRENT);
        await expect(
            page.getByRole('button', { name: 'User menu' })
        ).toBeVisible();
    });

    test('lets an admin try it', async ({ page }) => {
        const email = newEmail();
        await seedAdmin(await createUser(email, PASSWORD));
        const enroll = await signIn(page, email);
        await enroll.expectSignedInAs(email);
        await enroll.goto();
        await page.goto('/enroll/details');
        await enroll.expectScreen('Your details');
    });

    test('also when we cannot find out if it is on', async ({ page }) => {
        await switchNewEnrollment(true);
        await page.route(/getNewEnrollmentStatus/, (route) => route.abort());
        await page.goto('/enroll/classes');
        await expect(page).toHaveURL(CURRENT);
    });
});
