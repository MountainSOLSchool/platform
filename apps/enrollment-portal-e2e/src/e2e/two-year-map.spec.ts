import { expect, test } from '@playwright/test';
import {
    FirestoreRef,
    getFirestoreDoc,
    setFirestoreDoc,
} from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';

test.describe('Two-year map', () => {
    test.beforeEach(async ({ page }) => {
        for (const id of ['map-fire', 'map-knots']) {
            await setFirestoreDoc('units', id, {
                name: id === 'map-fire' ? 'Map Fire' : 'Map Knots',
                description: '',
                category: 'fire',
            });
        }
        await setFirestoreDoc('paths', 'e2e-map', {
            name: 'E2E Map',
            description: '',
            requirements: ['map-fire', 'map-knots'].map(
                (id) => new FirestoreRef(`units/${id}`)
            ),
        });
        await setFirestoreDoc('config', 'unitPlan', { by_semester: {} });
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/two-year-map');
        await page.getByRole('radio', { name: 'E2E Map' }).click();
    });

    const planned = async () =>
        JSON.stringify(await getFirestoreDoc('config/unitPlan'));

    test('staff plan a unit, it repeats, and it is still there later', async ({
        page,
    }) => {
        const squares = page
            .getByRole('row', { name: 'Map Fire' })
            .getByRole('button');
        await expect(squares).toHaveCount(8);
        await expect(page.getByText('2 still need a semester')).toBeVisible();

        await squares.first().click();
        await expect(squares.first()).toHaveAttribute('aria-pressed', 'true');
        await expect(page.getByText('1 still needs a semester')).toBeVisible();
        await expect.poll(planned).toContain('map-fire');

        await page.reload();
        await page.getByRole('radio', { name: 'E2E Map' }).click();
        await expect(squares.first()).toHaveAttribute('aria-pressed', 'true');

        await squares.first().click();
        await expect(squares.first()).toHaveAttribute('aria-pressed', 'false');
        await expect.poll(planned).not.toContain('map-fire');
    });

    test('a phone opens at this semester', async ({ page }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.reload();
        await expect(
            page.getByRole('columnheader', { name: /^Now/ })
        ).toBeInViewport({ ratio: 1 });
    });

    test('a change that fails to save is put back, and says so', async ({
        page,
    }) => {
        const square = page
            .getByRole('row', { name: 'Map Knots' })
            .getByRole('button')
            .first();
        await expect(square).toBeVisible();
        await page.route(/unitPlan/, (route) =>
            route.request().method() === 'POST'
                ? route.abort()
                : route.continue()
        );
        await square.click();
        await expect(page.getByRole('alert')).toContainText("didn't save");
        await expect(square).toHaveAttribute('aria-pressed', 'false');
    });
});
