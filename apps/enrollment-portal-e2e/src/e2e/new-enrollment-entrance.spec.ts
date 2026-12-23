import { test, expect, Page } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { E2E_USERS } from '../support/test-users';
import {
    createUser,
    seedAdmin,
    SEED,
    switchNewEnrollment,
} from '../support/seed';

const PASSWORD = 'E2eTester!1';
const NEW = /\/enroll\/classes$/;
const OLDER = /\/classes\/enrollment/;

const newEmail = () => `entrance-${crypto.randomUUID()}@e2e.mountainsol.test`;
const openMenu = (page: Page) =>
    page.getByRole('button', { name: 'Account menu' }).click();

test.describe('Getting to the new enrollment once it is open', () => {
    test('every link to enrolling leads there', async ({ page }) => {
        for (const path of ['/', '/classes', '/classes/enrollment', '/nope']) {
            await page.goto(path);
            await expect(page).toHaveURL(NEW);
        }
        await page.goto('/medic/sign-up');
        await page.getByRole('link', { name: 'Youth' }).click();
        await expect(page).toHaveURL(NEW);
    });

    for (const width of [320, 390, 1280]) {
        test(`Youth and Medic are in plain sight at ${width}px`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 844 });
            for (const [path, current] of [
                ['/enroll/classes', 'Youth'],
                ['/classes/enrollment?classic', 'Youth'],
                ['/medic/sign-up', 'Medic'],
            ]) {
                await page.goto(path, { waitUntil: 'domcontentloaded' });
                const programs = page.getByRole('navigation', {
                    name: 'Programs',
                });
                await expect(programs.getByRole('link')).toHaveText([
                    'Youth',
                    'Medic',
                ]);
                await expect(
                    programs.locator('[aria-current=page]')
                ).toHaveText(current);
                const { height } = (await programs
                    .getByRole('link', { name: 'Medic' })
                    .boundingBox())!;
                if (width < 620) expect(height).toBeGreaterThanOrEqual(44);
                expect(
                    await page.evaluate(
                        () =>
                            document.documentElement.scrollWidth -
                            window.innerWidth
                    )
                ).toBeLessThanOrEqual(0);
                if (process.env['SHOTS'])
                    await page.screenshot({
                        path: `${process.env['SHOTS']}-${width}-${path.split('/')[1]}.png`,
                    });
            }
        });
    }

    test('staff can still open the older one for a family', async ({
        page,
    }) => {
        await new EnrollmentPage(page).goto();
        await expect(page.locator('sol-class-card').first()).toBeVisible();
        await expect(page).toHaveURL(OLDER);
    });

    for (const width of [320, 1280]) {
        test(`the menu leads to the account, medic classes and back at ${width}px`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 844 });
            const email = newEmail();
            await createUser(email, PASSWORD);
            await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
            await expect(page).toHaveURL(NEW);
            const wide = await page.evaluate(
                () => document.documentElement.scrollWidth - window.innerWidth
            );
            expect(wide).toBeLessThanOrEqual(0);

            await openMenu(page);
            await expect(
                page.getByRole('menuitem', { name: 'Admin Dashboard' })
            ).toHaveCount(0);
            await page.getByRole('menuitem', { name: 'Students' }).click();
            await expect(page).toHaveURL(/\/account\/students$/);
            await page.goBack();
            // Nobody looks for medic classes behind an account icon.
            await page.getByRole('link', { name: 'Medic' }).click();
            await expect(page).toHaveURL(/\/medic\/sign-up$/);
            await page.goBack();
            await openMenu(page);
            await page.getByRole('menuitem', { name: 'Sign Out' }).click();
            await expect(page).toHaveURL(/\/user\/login$/);
        });
    }

    test('past enrollments offer a new class, or extras for the same ones', async ({
        page,
    }) => {
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.addendum.email,
            E2E_USERS.addendum.password
        );
        const canAnswer = Promise.withResolvers<void>();
        await page.route(/getNewEnrollmentStatus/, async (route) => {
            await canAnswer.promise;
            await route.continue();
        });
        await page.goto('/account/enrollments');
        await expect(page.getByText('Transaction ID:').first()).toBeVisible();
        await expect(
            page.getByRole('link', { name: 'Add to Enrollment' })
        ).toHaveCount(0);
        canAnswer.resolve();
        await page
            .getByRole('link', { name: 'Add Extras to These Classes' })
            .first()
            .click();
        await expect(page).toHaveURL(/\/classes\/enrollment\/addendum\//);
        await page.goto('/account/enrollments');
        await page.getByRole('link', { name: 'Add a Class' }).first().click();
        await expect(page.getByText('Adding a class for')).toBeVisible();
    });

    test('an admin can reach the dashboard and the permissions', async ({
        page,
    }) => {
        const email = newEmail();
        await seedAdmin(await createUser(email, PASSWORD));
        await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
        await expect(page).toHaveURL(NEW);
        await openMenu(page);
        await page.getByRole('menuitem', { name: 'Admin Dashboard' }).click();
        await expect(page).toHaveURL(/\/admin$/);
        await page
            .getByRole('link', { name: 'Permissions', exact: true })
            .first()
            .click();
        await expect(
            page.getByRole('heading', { name: 'Permissions', exact: true })
        ).toBeVisible();
    });

    test.describe('switched off', () => {
        test.beforeEach(() => switchNewEnrollment(false));
        test.afterEach(() => switchNewEnrollment(true));

        test('nothing changes, even for an admin', async ({ page }) => {
            const email = newEmail();
            await seedAdmin(await createUser(email, PASSWORD));
            await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
            await expect(page).toHaveURL(OLDER);
            await page.goto('/classes');
            await expect(page).toHaveURL(OLDER);
            await expect(
                page.locator('sol-class-card', { hasText: SEED.freeClassName })
            ).toBeVisible();
        });
    });

    test('a slow check says it is loading, and a stuck one is not waited for', async ({
        page,
    }) => {
        const loading = page.getByText('Loading…', { exact: true });
        const canAnswer = Promise.withResolvers<void>();
        await page.route(/getNewEnrollmentStatus/, async (route) => {
            await canAnswer.promise;
            await route.continue();
        });
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(loading).toBeVisible();
        canAnswer.resolve();
        await expect(page).toHaveURL(NEW);
        await expect(loading).toHaveCount(0);

        await page.unroute(/getNewEnrollmentStatus/);
        await page.route(/getNewEnrollmentStatus/, () => undefined);
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        await expect(loading).toBeVisible();
        await expect(page).toHaveURL(OLDER, { timeout: 10_000 });
        await expect(page.locator('sol-class-card').first()).toBeVisible();
    });

    test('a failed check leaves the older one open', async ({ page }) => {
        await page.route(/getNewEnrollmentStatus/, (route) => route.abort());
        await page.goto('/');
        await expect(page).toHaveURL(OLDER);
        await new NewEnrollmentPage(page).goto().catch(() => undefined);
        await expect(page).toHaveURL(OLDER);
    });
});
