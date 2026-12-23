import { expect, test, Page } from '@playwright/test';
import { FirestoreTimestamp, setFirestoreDoc } from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import {
    createUser,
    SEED,
    seedClass,
    switchNewEnrollment,
} from '../support/seed';

const PASSWORD = 'E2eTester!1';
const CREEK = { id: 'e2e-account-creek', name: 'E2E Account Creek' };
const OLD = { id: 'e2e-account-old', name: 'E2E Account Foragers' };
const at = (day: string) =>
    new FirestoreTimestamp(new Date(`${day}T17:00:00Z`));

const child = (page: Page, name: string) => page.getByRole('region', { name });

/** Two children paid for together, and an older enrollment that's cancelled. */
async function signIn(page: Page) {
    const email = `account-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const enroll = (name: string, classId: string, more: object) =>
        setFirestoreDoc('enrollment', `${uid}-${name}-${classId}`, {
            userId: uid,
            studentId: `${uid}-${name}`,
            studentName: `${name} Alder`,
            status: 'enrolled',
            classes: [{ id: classId, semesterId: SEED.semesterId }],
            additionalOptionIdsByClassId: {},
            discounts: [],
            ...more,
        });
    const together = {
        checkoutId: `${uid}-checkout`,
        transactionId: 'e2e-together',
        finalCost: 90,
        timestamp: at('2026-12-01'),
    };
    await enroll('Fern', CREEK.id, together);
    await enroll('Wren', CREEK.id, together);
    await enroll('Fern', OLD.id, {
        transactionId: 'e2e-old',
        finalCost: 80,
        timestamp: at('2025-09-01'),
    });
    await enroll('Wren', OLD.id, {
        transactionId: 'e2e-cancelled',
        finalCost: 70,
        refundedAmount: 70,
        status: 'revoked',
        timestamp: at('2025-08-01'),
    });
    await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
    return { uid, email };
}

test.describe('Account', () => {
    test.beforeEach(async () => {
        await seedClass(CREEK.id, {
            name: CREEK.name,
            live: false,
            weekday: 'Tu',
            daily_times: '4:00 to 5:30',
        });
        await seedClass(OLD.id, {
            name: OLD.name,
            live: false,
            start: at('2025-09-03'),
            end: at('2025-11-05'),
        });
    });

    test('shows who is in what, then what the family paid', async ({
        page,
    }) => {
        const { uid } = await signIn(page);
        await page.goto('/account/enrollments');
        const fern = child(page, 'Fern Alder');
        await expect(fern).toContainText(CREEK.name);
        await expect(fern).toContainText('Tuesdays, 4:00 to 5:30');
        await expect(fern.getByText(OLD.name)).toBeHidden();
        await fern.getByText('1 past class').click();
        await expect(fern.getByText(OLD.name)).toBeVisible();
        // Cancelled, so she isn't in it, and never was as far as this goes.
        await expect(child(page, 'Wren Alder')).not.toContainText('past class');

        const together = page
            .locator('sol-family-payment')
            .filter({ hasText: 'Fern Alder and Wren Alder' });
        await expect(together).toHaveCount(1);
        await expect(together).toContainText('$180');
        await together.locator('summary').click();
        await expect(together).toContainText('Transaction ID: e2e-together');
        await expect(
            page.locator('sol-family-payment').filter({ hasText: '$70' })
        ).toContainText('Refunded');

        await fern.getByRole('link', { name: 'Add a class' }).click();
        await expect(page).toHaveURL(new RegExp(`/enroll/`));
        expect(uid).toBeTruthy();
    });

    test('adds to an enrollment the older way while the new one is off', async ({
        page,
    }) => {
        await switchNewEnrollment(false);
        try {
            await signIn(page);
            await page.goto('/account/enrollments');
            await child(page, 'Fern Alder')
                .getByRole('link', { name: 'Add a class' })
                .click();
            await expect(page).toHaveURL(/\/classes\/enrollment\/addendum\//);
        } finally {
            await switchNewEnrollment(true);
        }
    });

    test('says so when it cannot load, and tries again', async ({ page }) => {
        await signIn(page);
        await page.route(/getMyEnrollments/, (route) => route.abort());
        await page.goto('/account/enrollments');
        await expect(page.getByRole('alert')).toContainText("couldn't load");
        await page.unroute(/getMyEnrollments/);
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(child(page, 'Fern Alder')).toBeVisible();
    });

    for (const width of [320, 390, 1280]) {
        test(`every page fits ${width}px, with the tabs between them`, async ({
            page,
        }) => {
            await page.setViewportSize({ width, height: 844 });
            await signIn(page);
            await page.goto('/account');
            for (const [tab, title] of [
                ['Enrollments', 'Enrollments'],
                ['Students', 'Students'],
                ['Account', 'Manage Account'],
            ]) {
                await page.getByRole('tab', { name: tab }).click();
                await expect(
                    page.getByRole('heading', { name: title, level: 1 })
                ).toBeVisible();
                await expect(page.getByText('Loading…')).toHaveCount(0);
                const problems = await page.evaluate(() => [
                    ...(document.documentElement.scrollWidth > window.innerWidth
                        ? ['scrolls sideways']
                        : []),
                    ...[
                        ...document.querySelectorAll<HTMLElement>(
                            'sol-account-shell :is(a[mat-tab-link], .mdc-button, summary)'
                        ),
                    ]
                        .filter(
                            (el) =>
                                el.getBoundingClientRect().height < 43.5 ||
                                el.getBoundingClientRect().right >
                                    window.innerWidth
                        )
                        .map((el) => el.textContent?.trim()),
                ]);
                expect(problems).toEqual([]);
            }
        });
    }
});
