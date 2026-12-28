import { expect, type Page, test } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import { createUser, SEED, seedAdmin, seedClass } from '../support/seed';

const PASSWORD = 'E2eTester!1';

async function signInAsStaff(page: Page): Promise<void> {
    const email = `units-${crypto.randomUUID()}@e2e.mountainsol.test`;
    await seedAdmin(await createUser(email, PASSWORD));
    await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
}

test('a class needs units, or an answer that it teaches none', async ({
    page,
}) => {
    await signInAsStaff(page);
    await page.goto(
        `/admin/classes/management/create?semesterId=${SEED.semesterId}`
    );

    const picker = page.locator('sol-unit-selector');
    const problem = page
        .locator('sol-messages')
        .getByText("Choose units, or tick that it doesn't teach any");
    await expect(picker).toBeVisible();
    await expect(problem).toHaveCount(0);

    await page.getByRole('button', { name: "Why can't I publish?" }).click();
    await expect(page.getByRole('dialog')).toContainText(
        "Choose units, or tick that it doesn't teach any"
    );
    await page.keyboard.press('Escape');
    await expect(problem).toBeVisible();

    await page
        .getByRole('checkbox', { name: "This class doesn't teach any units" })
        .check();
    await expect(problem).toHaveCount(0);
    await expect(picker).toBeHidden();
});

test('a published class with no answer yet can still be taken down', async ({
    page,
}) => {
    const classId = `units-${crypto.randomUUID()}`;
    await seedClass(classId, { name: 'Creek Walk' });
    await signInAsStaff(page);
    await page.goto(
        `/admin/classes/management/edit/${classId}?semesterId=${SEED.semesterId}`
    );
    const publish = page.getByRole('switch', { name: 'Publish class' });
    await expect(publish).toBeChecked();
    await expect(page.getByText('Cannot save')).toBeVisible();

    await publish.click();
    await page.getByRole('button', { name: 'Save Changes' }).click();
    await expect(page.getByText('Class updated successfully!')).toBeVisible();
});
