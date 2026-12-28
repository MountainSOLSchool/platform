import { expect, test } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';

/**
 * The header's admin menu is driven by the `roles` callable. Signing out must
 * hide it without a reload — the role stream used to drop the signed-out
 * emission and keep the last admin value.
 */
test.describe('Header admin menu', () => {
    test('disappears after sign-out', async ({ page }) => {
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin');

        const adminMenu = page.getByRole('link', { name: 'Admin Guide' });
        await expect(adminMenu).toBeVisible();

        await page.getByRole('button', { name: 'User menu' }).click();
        await page.getByRole('menuitem', { name: 'Sign Out' }).click();

        await expect(page).toHaveURL(/\/user\/login$/);
        await expect(adminMenu).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Sign In' })).toBeVisible();
    });

    test('opens the area you go to, and finds pages by name', async ({
        page,
    }) => {
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin');
        const menu = page.getByRole('navigation', { name: 'Admin menu' });
        await expect(menu.getByRole('link', { name: 'Checks' })).toHaveCount(0);
        await menu.getByRole('link', { name: 'Money' }).click();
        await expect(page).toHaveURL(/\/admin\/checks$/);
        await expect(menu.locator('[aria-current=page]')).toHaveText('Checks');

        await page.keyboard.press('ControlOrMeta+k');
        await page.keyboard.type('shirt');
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(/\/admin\/t-shirts$/);

        // Create stays in view however far the page scrolls.
        await page.setViewportSize({ width: 1280, height: 500 });
        await page.goto('/admin');
        await page.mouse.move(800, 300);
        await page.mouse.wheel(0, 2000);
        const create = page.getByRole('button', { name: 'Create' });
        await expect(create).toBeInViewport({ ratio: 1 });
        await create.click();
        await page.getByRole('menuitem', { name: 'New discount' }).click();
        await expect(page).toHaveURL(/\/admin\/discounts\/create$/);
    });

    test('makes room for itself on a staff page opened from another page', async ({
        page,
    }) => {
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/account/enrollments');
        await page.getByRole('button', { name: 'Toggle admin menu' }).click();
        await page
            .getByRole('button', { name: 'Enrollment', exact: true })
            .click();
        await page.getByRole('link', { name: 'Permissions' }).click();

        const heading = page.getByRole('heading', {
            level: 1,
            name: 'Permissions',
        });
        await expect(heading).toBeVisible();
        const menu = page.locator('.side-nav');
        await expect(async () => {
            const { x, width } = (await menu.boundingBox())!;
            expect(x).toBe(0);
            expect((await heading.boundingBox())!.x).toBeGreaterThan(x + width);
        }).toPass({ timeout: 5_000 });
    });
});
