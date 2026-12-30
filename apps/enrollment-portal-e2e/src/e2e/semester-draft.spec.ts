import { expect, test } from '@playwright/test';
import {
    deleteFirestoreCollection,
    FirestoreRef,
    setFirestoreDoc,
} from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';

test.describe('Semester draft', () => {
    test.beforeEach(async ({ page }) => {
        for (const id of ['draft-fire', 'draft-knots']) {
            await setFirestoreDoc('units', id, {
                name: id === 'draft-fire' ? 'Draft Fire' : 'Draft Knots',
                description: '',
                category: 'fire',
            });
        }
        await setFirestoreDoc('paths', 'e2e-draft', {
            name: 'E2E Draft',
            description: '',
            requirements: ['draft-fire', 'draft-knots'].map(
                (id) => new FirestoreRef(`units/${id}`)
            ),
        });
        // Planned everywhere, whichever semester is next.
        await setFirestoreDoc('config', 'unitPlan', {
            by_semester: Object.fromEntries(
                ['winter', 'spring', 'summer', 'fall'].flatMap((season) =>
                    [2020, 2021].map((year) => [
                        `${season}${year}`,
                        ['draft-fire'],
                    ])
                )
            ),
        });
        await deleteFirestoreCollection('semester_drafts');
        await setFirestoreDoc('teachers', 'e2e-ash', {
            first_name: 'Ash',
            last_name: 'Example',
        });
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/semester-draft');
    });

    test('staff plan from two drafts, still there later', async ({ page }) => {
        await page.getByRole('button', { name: 'Start a draft' }).click();
        await page.getByRole('button', { name: 'Change: Draft Fire' }).click();
        await page.getByRole('combobox', { name: 'Teacher' }).click();
        await page.getByRole('option', { name: 'Ash Example' }).click();
        await page.getByRole('combobox', { name: 'Day' }).click();
        await page.getByRole('option', { name: 'Thursday' }).click();
        await page.getByLabel('Class name (optional)').fill('Fire Club');
        await page.getByRole('button', { name: /^Done/ }).click();
        await page.getByRole('button', { name: 'Agree: Fire Club' }).click();
        await page.getByRole('button', { name: 'Go with this draft' }).click();
        await page.getByRole('button', { name: 'Copy' }).click();
        const saved = page.waitForResponse(
            (response) =>
                response.url().includes('semesterDrafts') &&
                !!response.request().postData()?.includes('isOut":true')
        );
        await page.getByRole('button', { name: 'Take out: Fire Club' }).click();
        await saved;

        await page.reload();
        await expect(
            page.getByText('1 class in the draft, 1 agreed')
        ).toBeVisible();
        await expect(page.getByText('Thursday with Ash Example')).toBeVisible();
        await page.getByRole('radio', { name: 'Draft 1 copy' }).click();
        await expect(
            page.getByText('0 classes in the draft, 0 agreed')
        ).toBeVisible();

        await page.getByRole('radio', { name: 'Planning table' }).click();
        await page.getByRole('checkbox', { name: 'Fire Club' }).check();
        await page.getByRole('radio', { name: 'Class by class' }).click();
        // Back as it was, and still agreed.
        await expect(
            page.getByText('1 class in the draft, 1 agreed')
        ).toBeVisible();
    });

    test('staff turn the draft they picked into classes, once', async ({
        page,
    }) => {
        await page.getByRole('button', { name: 'Start a draft' }).click();
        await page.getByRole('button', { name: 'Agree: Draft Fire' }).click();
        await page.getByRole('button', { name: 'Go with this draft' }).click();
        await page.getByRole('button', { name: 'Make draft classes' }).click();
        await page.getByRole('checkbox', { name: /Draft Fire/ }).check();
        await page.getByRole('button', { name: 'Make 1 class' }).click();
        await expect(page.getByText('This is a class now.')).toBeVisible();

        await page.reload();
        await expect(page.getByText('This is a class now.')).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Make draft classes' })
        ).toHaveCount(0);
        await page
            .getByRole('link', { name: 'Edit the class: Draft Fire' })
            .click();
        await expect(page.getByLabel('Class Name')).toHaveValue('Draft Fire');
        await expect(
            page.getByRole('switch', { name: /Publish class/ })
        ).not.toBeChecked();

        const semesterId = new URL(page.url()).searchParams.get('semesterId');
        await deleteFirestoreCollection(`semesters/${semesterId}/classes`);
    });

    test('nobody signed out can open it', async ({ browser }) => {
        const signedOut = await browser.newContext();
        const visitor = await signedOut.newPage();
        await visitor.goto('/admin/semester-draft');
        await expect(visitor).toHaveURL(/\/user\/login/);
        await expect(visitor.getByText('Semester draft')).toHaveCount(0);
        await signedOut.close();
    });
});
