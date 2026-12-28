import { expect, test } from '@playwright/test';
import { FirestoreTimestamp, setFirestoreDoc } from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { SEED, seedClass } from '../support/seed';
import { E2E_USERS } from '../support/test-users';

const CLASS = { id: 'e2e-shared-class', name: 'E2E Shared Payment' };

test.describe('Enrollments paid for together', () => {
    test.beforeEach(async () => {
        await seedClass(CLASS.id, { name: CLASS.name, live: false });
        for (const child of ['Fern', 'Wren'])
            await setFirestoreDoc('enrollment', `e2e-shared-${child}`, {
                userId: 'e2e-shared-parent',
                studentId: `e2e-shared-${child}`,
                studentName: `${child} Shared`,
                status: 'enrolled',
                classes: [{ id: CLASS.id, semesterId: SEED.semesterId }],
                additionalOptionIdsByClassId: {},
                discounts: [],
                finalCost: 90,
                checkoutId: 'e2e-shared-checkout',
                transactionId: 'e2e-shared-payment',
                timestamp: new FirestoreTimestamp(new Date()),
            });
    });

    test('staff see who shares a payment, and why a refund is too early', async ({
        page,
    }) => {
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/enrollments');
        const row = page
            .getByRole('row')
            .filter({ hasText: /^\s*\d+\s*content_copy\s*Wren Shared/ });
        await expect(row).toContainText('Fern Shared');

        // The emulator has no real payment to be too early for.
        await page.route(/revokeEnrollment/, (route) =>
            route.request().method() === 'POST'
                ? route.fulfill({
                      json: {
                          data: {
                              refused: {
                                  reason: 'notSettled',
                                  isPaymentShared: true,
                              },
                          },
                      },
                      headers: { 'Access-Control-Allow-Origin': '*' },
                  })
                : route.continue()
        );
        await row.getByRole('button', { name: 'Revoke & Refund' }).click();
        await expect(
            page.getByText("One payment also covered Fern Shared, who won't")
        ).toBeVisible();
        const access = page.getByRole('checkbox', {
            name: "Also remove this account's access to Wren Shared",
        });
        await expect(access).toHaveCount(0);
        await page.getByRole('checkbox', { name: CLASS.name }).check();
        await expect(access).not.toBeChecked();
        await access.check();
        const sent = page.waitForRequest(
            (request) =>
                /revokeEnrollment/.test(request.url()) &&
                request.method() === 'POST'
        );
        await page
            .getByRole('dialog')
            .getByRole('button', { name: 'Revoke & Refund' })
            .click();
        expect((await sent).postDataJSON().data).toMatchObject({
            removesAccess: true,
        });
        await expect(page.getByRole('alert')).toContainText(
            'Nothing was refunded, and Wren Shared is still enrolled.'
        );
        await expect(row).toContainText('Enrolled');
    });

    test('staff find a child, and copy cells out', async ({
        page,
        context,
    }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/enrollments');
        await page.getByLabel('Search', { exact: true }).fill('fern shared');
        await expect(
            page.getByRole('button', { name: 'Copy all 2 rows' })
        ).toBeVisible();
        await page.getByRole('button', { name: 'Student Name' }).click();
        await page
            .getByRole('gridcell', { name: 'Fern Shared' })
            .first()
            .click();
        await page.keyboard.press('Shift+ArrowDown');
        await page.keyboard.press('ControlOrMeta+c');
        await expect(page.getByText('Copied 2 cells')).toBeVisible();
        expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
            'Fern Shared\nWren Shared'
        );
    });

    test('on a phone each enrollment is a card that fits', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 844 });
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/enrollments');
        const card = page
            .getByRole('listitem')
            .filter({ hasText: /^\s*Wren Shared/ });
        await expect(card).toContainText('Paid with Fern Shared');
        await expect(
            card.getByRole('button', { name: 'Revoke & Refund' })
        ).toBeVisible();
        expect(
            await page.evaluate(
                () => document.documentElement.scrollWidth - innerWidth
            )
        ).toBeLessThanOrEqual(0);
    });
});
