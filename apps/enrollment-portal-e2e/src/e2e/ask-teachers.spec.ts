import { expect, test } from '@playwright/test';
import {
    deleteFirestoreCollection,
    FirestoreRef,
    setFirestoreDoc,
} from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';

test.describe('Ask teachers', () => {
    test.beforeEach(async ({ page }) => {
        for (const id of ['ask-fire', 'ask-knots']) {
            await setFirestoreDoc('units', id, {
                name: id === 'ask-fire' ? 'Ask Fire' : 'Ask Knots',
                description: '',
                category: 'fire',
            });
        }
        await setFirestoreDoc('paths', 'e2e-ask', {
            name: 'E2E Ask',
            description: '',
            requirements: ['ask-fire', 'ask-knots'].map(
                (id) => new FirestoreRef(`units/${id}`)
            ),
        });
        // Planned everywhere, whichever semester is next.
        await setFirestoreDoc('config', 'unitPlan', {
            by_semester: Object.fromEntries(
                ['winter', 'spring', 'summer', 'fall'].flatMap((season) =>
                    [2020, 2021].map((year) => [
                        `${season}${year}`,
                        ['ask-fire', 'ask-knots'],
                    ])
                )
            ),
        });
        await deleteFirestoreCollection('teacher_asks');
        await setFirestoreDoc('teachers', 'e2e-ash', {
            first_name: 'Ash',
            last_name: 'Example',
        });
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/ask-teachers');
    });

    test('staff choose units and write down an answer, still there later', async ({
        page,
    }) => {
        await page.getByRole('checkbox', { name: 'Ask Knots' }).uncheck();
        await page.getByRole('button', { name: 'Save this list' }).click();
        await page
            .getByRole('button', {
                name: 'Write down answer from Ash Example',
            })
            .click();
        await page
            .getByRole('radiogroup', { name: 'Ask Fire' })
            .getByRole('radio', { name: 'Yes' })
            .click();
        await page.getByRole('button', { name: 'Thu' }).click();
        await page
            .getByLabel("Something else they'd love to teach")
            .fill('Map-making');
        await page.getByRole('button', { name: 'Save answer' }).click();
        await expect(page.getByText('Yes: Ash Example.')).toBeVisible();

        await page.reload();
        await expect(page.getByText('Yes: Ash Example.')).toBeVisible();
        await expect(page.getByText('Free Thu')).toBeVisible();
        await expect(
            page.getByText('Would also love to teach: Map-making')
        ).toBeVisible();
        await expect(
            page.getByRole('checkbox', { name: 'Ask Knots' })
        ).not.toBeChecked();
    });

    test('nobody signed out can open it', async ({ browser }) => {
        const signedOut = await browser.newContext();
        const visitor = await signedOut.newPage();
        await visitor.goto('/admin/ask-teachers');
        await expect(visitor).toHaveURL(/\/user\/login/);
        await expect(visitor.getByText('What to ask about')).toHaveCount(0);
        await signedOut.close();
    });
});
