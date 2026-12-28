import { expect, type Page, test } from '@playwright/test';

const FIRST_AID = {
    id: 'first-aid',
    name: 'Wilderness First Aid',
    description: 'Two days outdoors.',
    cost: 185,
    location: 'Morgantown',
    date: 'March 13, 2027',
    time: '9:00 AM - 5:00 PM',
    enrolledCount: 11,
    maxStudents: 12,
};
const CPR = { ...FIRST_AID, id: 'cpr', name: 'CPR', enrolledCount: 12 };

const answerClasses = (page: Page, classes: Array<object>) =>
    page.route(/getMedicClasses/, (route) =>
        route.fulfill({ json: { data: { classes } } })
    );

test.describe('Medic sign-up', () => {
    for (const width of [320, 1280]) {
        test(`lists classes and opens one at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 800 });
            await answerClasses(page, [FIRST_AID, CPR]);
            await page.goto('/medic/sign-up');

            const firstAid = page.getByRole('region', { name: FIRST_AID.name });
            await expect(firstAid).toContainText('1 spot left');
            const cpr = page.getByRole('region', { name: CPR.name });
            await expect(cpr).toContainText('Full');
            await expect(cpr.getByRole('button')).toHaveCount(0);
            expect(
                await page.evaluate(
                    () =>
                        document.documentElement.scrollWidth <=
                        window.innerWidth
                )
            ).toBe(true);

            // Without a mouse.
            await firstAid.getByRole('button').press('Enter');
            const pay = page.getByRole('button', {
                name: 'Sign up and pay $185.00',
            });
            await expect(pay).toBeDisabled();
            await page.getByLabel('Email').fill('robin');
            await page.getByLabel('Full name').focus();
            await expect(
                page.getByText("doesn't look like a full email")
            ).toBeVisible();

            await page
                .getByRole('button', { name: 'All medic classes' })
                .click();
            await expect(firstAid).toBeVisible();
        });
    }

    test('says when no classes are open', async ({ page }) => {
        await answerClasses(page, []);
        await page.goto('/medic/sign-up');
        await expect(
            page.getByText('No medic classes are open right now')
        ).toBeVisible();
    });

    test('says so when classes cannot load, and tries again', async ({
        page,
    }) => {
        await page.route(/getMedicClasses/, (route) => route.abort());
        await page.goto('/medic/sign-up');
        await expect(page.getByRole('alert')).toContainText(
            'Unable to load classes'
        );
        await page.unroute(/getMedicClasses/);
        await answerClasses(page, [FIRST_AID]);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(
            page.getByRole('region', { name: FIRST_AID.name })
        ).toBeVisible();
    });
});
