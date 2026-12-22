import { test, expect } from '@playwright/test';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { createUser, SEED } from '../support/seed';
import { latestSignInLink, signInTestUser } from '../support/emulator';

const PASSWORD = 'E2eTester!1';
let count = 0;
/** Every test has its own accounts, so they can't affect each other. */
const newEmail = (name: string) =>
    `${name}-${Date.now()}-${count++}@e2e.mountainsol.test`;

test.describe('New enrollment: signing in', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('an emailed link opens an existing account, with classes kept', async ({
        page,
        context,
    }) => {
        const email = newEmail('existing');
        const { uid } = await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await enroll.add(SEED.paidClassName);
        await enroll.expectTotal('$100');
        await page.getByRole('button', { name: 'Continue' }).click();
        await enroll.askForLink(email);

        // Email apps open links in a new tab.
        const tab = await context.newPage();
        await tab.goto(await latestSignInLink(email));
        await new NewEnrollmentPage(tab).expectSignedInAs(email);
        expect((await signInTestUser(email, PASSWORD)).uid).toBe(uid);
        await tab.goto('/enroll/classes');
        await new NewEnrollmentPage(tab).expectTotal('$100');

        // The first tab notices and can carry on too.
        await page.getByRole('button', { name: 'Continue' }).click();
        await enroll.expectSignedInAs(email);
    });

    test('a link opened on another device asks for the email', async ({
        page,
        browser,
    }) => {
        const email = newEmail('device');
        await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        await enroll.askForLink(email);

        const otherDevice = await browser.newContext();
        const other = await otherDevice.newPage();
        await other.goto(await latestSignInLink(email));
        await other.getByLabel('Email').fill(newEmail('wrong'));
        await other.getByRole('button', { name: 'Sign in' }).click();
        await expect(other.getByRole('alert')).toContainText(
            "isn't the email we sent the link to"
        );
        await other.getByLabel('Email').fill(email);
        await other.getByRole('button', { name: 'Sign in' }).click();
        await new NewEnrollmentPage(other).expectSignedInAs(email);
        await otherDevice.close();
    });

    test('a used link explains itself and offers a new one', async ({
        page,
    }) => {
        const email = newEmail('used');
        await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        await enroll.askForLink(email);
        const link = await latestSignInLink(email);
        await page.goto(link);
        await enroll.expectSignedInAs(email);
        await page.getByRole('button', { name: /Sign out/ }).click();
        await expect(page).toHaveURL(/\/enroll\/sign-in$/);

        await page.goto(link);
        await page.getByLabel('Email').fill(email);
        await page.getByRole('button', { name: 'Sign in' }).click();
        await expect(page.getByRole('alert')).toContainText('already used');
        await page.getByRole('button', { name: 'Get a new link' }).click();
        await enroll.askForLink(email);
    });

    test('a new parent is asked once, then continues', async ({ page }) => {
        const email = newEmail('new');
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        await enroll.askForLink(email);
        await page.goto(await latestSignInLink(email));
        await enroll.expectAskedIfNew(email);
        await page.getByRole('button', { name: "Yes, I'm new" }).click();
        await enroll.expectSignedInAs(email);
    });

    test('a returning parent with a different Google email gets back to their account and connects Google', async ({
        page,
    }) => {
        const email = newEmail('family');
        const googleEmail = newEmail('google');
        const { uid } = await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);

        await enroll.goToSignIn();
        await enroll.chooseGoogleAccount('Continue with Google', googleEmail);
        await enroll.expectAskedIfNew(googleEmail);
        await page
            .getByRole('button', { name: "No, I've enrolled before" })
            .click();
        await expect(page.getByText('Welcome back.')).toBeVisible();

        await enroll.signInWithPassword(email, PASSWORD);
        await enroll.expectSignedInAs(email);
        // Works only because the mistaken Google account is gone.
        await enroll.chooseGoogleAccount('Connect Google', googleEmail);
        await expect(page.getByText('Google is connected.')).toBeVisible();

        await page.getByRole('button', { name: /Sign out/ }).click();
        const opened = page.waitForEvent('popup');
        await page
            .getByRole('button', { name: 'Continue with Google' })
            .click();
        await (await opened).getByText(googleEmail).click();
        await enroll.expectSignedInAs(email);
        expect((await signInTestUser(email, PASSWORD)).uid).toBe(uid);
    });

    test('closing the Google window leaves every other way in open', async ({
        page,
    }) => {
        const email = newEmail('closed');
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        const opened = page.waitForEvent('popup');
        const google = page.getByRole('button', {
            name: 'Continue with Google',
        });
        await google.click();
        await (await opened).close();
        await expect(google).toBeEnabled();
        await enroll.askForLink(email);
        await expect(page.getByRole('alert')).toHaveCount(0);
    });

    test('an existing password works, and a wrong one is explained', async ({
        page,
    }) => {
        const email = newEmail('password');
        await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        await enroll.signInWithPassword(email, 'wrong-one');
        await expect(page.getByRole('alert')).toContainText("don't match");
        await page.getByLabel('Password').fill(PASSWORD);
        await page
            .getByRole('button', { name: 'Sign in', exact: true })
            .click();
        await enroll.expectSignedInAs(email);
    });

    test('a mistyped email is explained on leaving the box and clears while typing', async ({
        page,
    }) => {
        await new NewEnrollmentPage(page).goToSignIn();
        const box = page.getByLabel('Email');
        await box.pressSequentially('robin@');
        await expect(page.getByRole('alert')).toHaveCount(0);
        await box.blur();
        await expect(page.getByRole('alert')).toContainText('Enter an email');
        await box.pressSequentially('example.com');
        await expect(page.getByRole('alert')).toHaveCount(0);
    });

    test('later steps need a sign-in, and signing in skips this step', async ({
        page,
    }) => {
        const email = newEmail('guard');
        await createUser(email, PASSWORD);
        const enroll = new NewEnrollmentPage(page);
        await page.goto('/enroll/who');
        await expect(page).toHaveURL(/\/enroll\/sign-in$/);
        await enroll.signInWithPassword(email, PASSWORD);
        await enroll.expectSignedInAs(email);
        await page.goto('/enroll/sign-in');
        await enroll.expectSignedInAs(email);
    });

    for (const width of [320, 1280]) {
        test(`fits ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 });
            const enroll = new NewEnrollmentPage(page);
            await enroll.goToSignIn();
            await page.getByRole('button', { name: 'Use my password' }).click();
            const tooSmallOrWide = await page.evaluate(() => ({
                wide: document.documentElement.scrollWidth - window.innerWidth,
                small: [
                    ...document.querySelectorAll('sol-enroll-shell button'),
                ].filter((b) => b.getBoundingClientRect().height < 44).length,
                // Smaller text makes iPhones zoom in on the box.
                tinyBoxes: [
                    ...document.querySelectorAll('sol-enroll-shell input'),
                ].filter((i) => parseFloat(getComputedStyle(i).fontSize) < 16)
                    .length,
            }));
            expect(tooSmallOrWide).toEqual({ wide: 0, small: 0, tinyBoxes: 0 });
        });
    }
});
