import { test, expect } from '@playwright/test';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { SEED, seedClass } from '../support/seed';

const [morning, afternoon] = SEED.bundleClassNames;

test.describe('New enrollment: picking classes', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('adds and removes classes, with the total always on screen', async ({
        page,
    }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await expect(
            page.getByRole('button', { name: 'Continue' })
        ).toHaveCount(0);

        await enroll.add(SEED.paidClassName);
        await enroll.expectTotal('$100');
        await expect(
            page.getByRole('button', { name: 'Continue' })
        ).toBeInViewport({ ratio: 1 });

        await enroll.remove(SEED.paidClassName);
        await expect(
            page.getByRole('button', { name: 'Continue' })
        ).toHaveCount(0);
    });

    test('a class page link opens with that class picked, once', async ({
        page,
    }) => {
        const enroll = new NewEnrollmentPage(page);
        await page.goto(`/enroll/classes?add=${SEED.paidClassId}`);
        await enroll.expectTotal('$100');
        const card = page.locator(`[data-class-id="${SEED.paidClassId}"]`);
        await expect(card.getByRole('heading')).toBeInViewport();
        await expect(page).toHaveURL(/\/enroll\/classes$/);

        await enroll.remove(SEED.paidClassName);
        await expect(
            page.getByRole('button', { name: 'Continue' })
        ).toHaveCount(0);
        await page.reload();
        await expect(enroll.cards().first()).toBeVisible();
        await expect(
            page.getByRole('button', { name: 'Continue' })
        ).toHaveCount(0);
    });

    test('prices a sliding scale by a tap or a typed amount', async ({
        page,
    }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await enroll.add(SEED.slidingClassName);
        await enroll.expectTotal('$100');

        await page.getByRole('button', { name: '$60', exact: true }).click();
        await enroll.expectTotal('$60');

        await page.getByLabel('Or another amount').fill('75');
        await enroll.expectTotal('$75');

        await page.getByLabel('Or another amount').fill('20');
        await expect(page.getByRole('alert')).toContainText(
            'Enter an amount from $60 to $140'
        );
        await enroll.expectTotal('$75');
    });

    test('prices add-ons', async ({ page }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await enroll.add(SEED.freeClassName);
        await enroll.expectTotal('$0');
        await page
            .getByRole('checkbox', { name: SEED.paidOptionDescription })
            .check();
        await enroll.expectTotal('$25');
    });

    test('sells a bundle for less and applies the multi-class discount', async ({
        page,
    }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();

        await enroll.add(morning);
        await enroll.expectTotal('$100');
        await expect(
            page.getByText('Save 20% when you add 1 more')
        ).toBeVisible();

        await page
            .getByRole('button', { name: `Add all of ${SEED.bundleName}` })
            .click();
        // $150 for the day instead of $200, then 20% off.
        await enroll.expectTotal('$120');
        await expect(page.getByText('when you add')).toHaveCount(0);

        await enroll.remove(afternoon);
        await enroll.expectTotal('$100');
    });

    test('hides closed classes and marks full ones', async ({ page }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await expect(enroll.card(SEED.closedClassName)).toHaveCount(0);
        const full = enroll.card(SEED.fullClassName);
        await expect(full.getByText('Full', { exact: true })).toBeVisible();
        await expect(full.getByRole('button', { name: /^Add/ })).toHaveCount(0);
    });

    test("shows only classes for the child's grade", async ({ page }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await page.getByLabel("Your child's grade").selectOption('3');
        await expect(enroll.card(SEED.slidingClassName)).toBeVisible();
        await expect(enroll.card(morning)).toHaveCount(0);
        await page.getByLabel("Your child's grade").selectOption('7');
        await expect(enroll.card(SEED.slidingClassName)).toHaveCount(0);
        await expect(enroll.card(morning)).toBeVisible();
    });

    test('keeps picks after a reload and the back button', async ({ page }) => {
        const enroll = new NewEnrollmentPage(page);
        await enroll.goto();
        await enroll.add(SEED.slidingClassName);
        await page.getByRole('button', { name: '$140', exact: true }).click();
        await enroll.expectTotal('$140');

        await page.reload({ waitUntil: 'domcontentloaded' });
        await enroll.expectTotal('$140');

        await page.getByRole('button', { name: 'Continue' }).click();
        await expect(page).toHaveURL(/\/enroll\/sign-in$/);
        await page.goBack();
        await expect(page).toHaveURL(/\/enroll\/classes$/);
        await enroll.expectTotal('$140');
    });

    test.describe('photos', () => {
        const PHOTO = { id: 'e2e-photo', name: 'E2E Photo Class' };
        const URL = 'https://photos.e2e.test/creek.svg';

        test.beforeAll(() =>
            seedClass(PHOTO.id, { name: PHOTO.name, thumbnailUrl: URL })
        );
        test.afterAll(() =>
            seedClass(PHOTO.id, { name: PHOTO.name, live: false })
        );

        test('are on the card before anything is opened', async ({ page }) => {
            await page.route(URL, (route) =>
                route.fulfill({
                    contentType: 'image/svg+xml',
                    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="400"/>',
                })
            );
            const enroll = new NewEnrollmentPage(page);
            await enroll.goto();
            const card = enroll.card(PHOTO.name);
            await card.scrollIntoViewIfNeeded();
            await expect(card.locator('img')).toBeVisible();
            const widths = await card.evaluate((element) => [
                element.clientWidth,
                element.querySelector('img')!.clientWidth,
            ]);
            expect(widths[1]).toBe(widths[0]);
            await expect(enroll.card(SEED.paidClassName)).toBeVisible();
            await expect(
                enroll.card(SEED.paidClassName).locator('img')
            ).toHaveCount(0);
        });

        test('that fail to load leave a plain card', async ({ page }) => {
            await page.route(URL, (route) => route.abort());
            const enroll = new NewEnrollmentPage(page);
            await enroll.goto();
            const card = enroll.card(PHOTO.name);
            await card.scrollIntoViewIfNeeded();
            await expect(card.locator('img')).toHaveCount(0);
            await enroll.add(PHOTO.name);
        });
    });

    test('offers another try when classes fail to load', async ({ page }) => {
        await page.route(/classesBySemester/, (route) => route.abort());
        await page.goto('/enroll', { waitUntil: 'domcontentloaded' });
        await expect(
            page.getByText("We couldn't load the classes")
        ).toBeVisible();
        await page.unroute(/classesBySemester/);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(
            new NewEnrollmentPage(page).card(SEED.paidClassName)
        ).toBeVisible();
    });

    for (const width of [320, 390, 1280]) {
        test(`fits ${width}px without sideways scrolling`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 });
            const enroll = new NewEnrollmentPage(page);
            await enroll.goto();
            await enroll.add(SEED.slidingClassName);
            await enroll.add(morning);
            await enroll.expectTotal('$200');
            expect(
                await page.evaluate(() => document.documentElement.scrollWidth)
            ).toBeLessThanOrEqual(width);

            // Every control is big enough to tap.
            const small = await page.evaluate(() =>
                [...document.querySelectorAll('sol-enroll-shell button')]
                    .map((button) => ({
                        text: button.textContent?.trim(),
                        height: button.getBoundingClientRect().height,
                    }))
                    .filter(({ height }) => height < 44)
            );
            expect(small).toEqual([]);

            const summary = page.locator('sol-order-summary');
            await (width >= 900
                ? expect(summary).toContainText(SEED.slidingClassName)
                : expect(summary).toBeHidden());
        });
    }
});
