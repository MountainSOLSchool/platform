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

        const adminMenu = page.getByRole('link', {
            name: 'Student Info Sheets',
        });
        await expect(adminMenu.first()).toBeVisible();

        await page.getByRole('button', { name: 'User menu' }).click();
        await page.getByRole('menuitem', { name: 'Sign Out' }).click();

        await expect(page).toHaveURL(/\/user\/login$/);
        await expect(adminMenu).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Sign In' })).toBeVisible();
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
        await page.getByRole('link', { name: 'Permissions' }).click();

        const heading = page.getByRole('heading', {
            level: 1,
            name: 'Permissions',
        });
        await expect(heading).toBeVisible();
        const menu = page.locator('mat-sidenav');
        await expect(async () => {
            const { x, width } = (await menu.boundingBox())!;
            expect(x).toBe(0);
            expect((await heading.boundingBox())!.x).toBeGreaterThan(x + width);
        }).toPass({ timeout: 5_000 });
    });
});
