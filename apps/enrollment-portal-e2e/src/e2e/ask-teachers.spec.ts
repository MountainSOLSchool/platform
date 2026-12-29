import { expect, test } from '@playwright/test';
import {
    deleteFirestoreCollection,
    FirestoreRef,
    setFirestoreDoc,
} from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';

test.describe('Ask teachers', () => {
    test.beforeEach(async ({ page, context }) => {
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
        await deleteFirestoreCollection('teacher_links');
        await setFirestoreDoc('teachers', 'e2e-ash', {
            first_name: 'Ash',
            last_name: 'Example',
        });
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await new EnrollmentPage(page).loginStandalone(
            E2E_USERS.admin.email,
            E2E_USERS.admin.password
        );
        await page.goto('/admin/ask-teachers');
    });

    test('a teacher answers from their link, signed out, and staff see it', async ({
        page,
        browser,
    }) => {
        await page.getByRole('checkbox', { name: 'Ask Knots' }).uncheck();
        await page.getByRole('button', { name: 'Get the links' }).click();
        await page
            .getByRole('button', { name: 'Copy message for Ash Example' })
            .click();
        await expect(page.getByText('Copied a message for Ash')).toBeVisible();
        const message = await page.evaluate(() =>
            navigator.clipboard.readText()
        );
        const [link] = /http\S+$/.exec(message) ?? [];
        expect(link).toMatch(/\/teach\/[\w-]{22}$/);

        const signedOut = await browser.newContext({
            viewport: { width: 390, height: 844 },
        });
        const teacher = await signedOut.newPage();
        await teacher.goto(link ?? '');
        await expect(teacher.getByText('Hi Ash.')).toBeVisible();
        await expect(teacher.getByText('Ask Knots')).toHaveCount(0);
        const send = teacher.getByRole('button', { name: 'Send my answers' });
        await expect(send).toBeDisabled();
        await teacher
            .getByRole('radiogroup', { name: 'Ask Fire' })
            .getByRole('radio', { name: 'Yes' })
            .click();
        await teacher.getByRole('button', { name: 'Thu' }).click();
        await teacher.getByLabel('Your idea').fill('Map-making');
        await send.click();
        await expect(teacher.getByText('Thank you!')).toBeVisible();

        await teacher.reload();
        await expect(teacher.getByRole('radio', { name: 'Yes' })).toBeChecked();
        await expect(teacher.getByLabel('Your idea')).toHaveValue('Map-making');
        await signedOut.close();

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

    test('a link that opens nothing says so', async ({ page }) => {
        await page.goto('/teach/wrong');
        await expect(page.getByRole('alert')).toContainText(
            "couldn't open this page"
        );
    });
});
