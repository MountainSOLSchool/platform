import { expect, Page, test } from '@playwright/test';
import { SEED, switchNewEnrollment } from '../support/seed';

/** As on a class page's Enroll button. */
const LINK = `/enroll/classes?add=${SEED.paidClassId}`;
const OLDER = /\/classes\/enrollment/;

const expectPicked = async (page: Page) => {
    await expect(
        page.getByRole('button', { name: `Remove ${SEED.paidClassName}` })
    ).toBeVisible();
    await expect(page).toHaveURL(/\/enroll\/classes$/);
};
/** Holds the answer back, as when the server has to start after a quiet spell. */
const holdAnswer = async (page: Page) => {
    const { promise, resolve } = Promise.withResolvers<void>();
    await page.route(/getNewEnrollmentStatus/, async (route) => {
        await promise;
        await route.continue();
    });
    return resolve;
};
const open = (page: Page, path: string) =>
    page.goto(path, { waitUntil: 'domcontentloaded' });

test.describe('Finding out whether the new enrollment is open', () => {
    test('a late answer leads to the new one, with the class picked', async ({
        page,
    }) => {
        const answer = await holdAnswer(page);
        await open(page, LINK);
        await expectPicked(page);
        const answered = page.waitForResponse(/getNewEnrollmentStatus/);
        answer();
        await answered;
        await expectPicked(page);
    });

    test('so does no answer, from anywhere, and never in circles', async ({
        page,
    }) => {
        await page.route(/getNewEnrollmentStatus/, (route) => route.abort());
        const visited: Array<string> = [];
        page.on('framenavigated', (frame) => visited.push(frame.url()));
        await open(page, LINK);
        await expectPicked(page);
        for (const path of ['/', '/classes/enrollment', '/enroll']) {
            await open(page, path);
            await expectPicked(page);
        }
        expect(visited.length).toBeLessThan(20);
    });

    test('a link to the older one keeps the class it asked for', async ({
        page,
    }) => {
        await open(page, `/classes/enrollment?add=${SEED.paidClassId}`);
        await expectPicked(page);
    });

    test.describe('when it is really closed', () => {
        test.beforeEach(() => switchNewEnrollment(false));
        test.afterEach(() => switchNewEnrollment(true));

        test('a prompt answer leads to the older one', async ({ page }) => {
            await open(page, LINK);
            await expect(page).toHaveURL(OLDER);
            await expect(page).toHaveURL(new RegExp(SEED.paidClassId));
            await expect(page.locator('sol-class-card').first()).toBeVisible();
        });

        test('a late answer moves them to the older one, and leaves them there', async ({
            page,
        }) => {
            const answer = await holdAnswer(page);
            await open(page, LINK);
            await expectPicked(page);
            answer();
            await expect(page).toHaveURL(OLDER);
            await expect(page.locator('sol-class-card').first()).toBeVisible();
        });

        test('without an answer, the next page asks again', async ({
            page,
        }) => {
            await page.route(
                /getNewEnrollmentStatus/,
                (route) => route.abort(),
                { times: 1 }
            );
            await open(page, LINK);
            await expectPicked(page);
            await page.getByRole('link', { name: 'Medic classes' }).click();
            await expect(page).toHaveURL(/\/medic\/sign-up$/);
            await page.goBack();
            await expect(page).toHaveURL(OLDER);
            await expect(page.locator('sol-class-card').first()).toBeVisible();
        });
    });
});
