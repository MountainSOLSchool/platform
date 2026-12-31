import { expect, test, Page } from '@playwright/test';
import {
    FirestoreRef,
    getFirestoreDoc,
    setFirestoreDoc,
} from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import {
    answerEverything,
    createUser,
    seedAdmin,
    seedClass,
    seedSiblings,
} from '../support/seed';

const PASSWORD = 'E2eTester!1';
const CLASS = { id: 'e2e-staff-class', name: 'E2E Staff Class' };
const newEmail = () => `staff-${crypto.randomUUID()}@e2e.mountainsol.test`;

const staffBar = (page: Page) =>
    page.getByRole('navigation', { name: 'Staff' });

/** Everything on screen that's cut off, or too small to tap. */
const layoutProblems = (page: Page) =>
    page.evaluate(() => [
        ...(document.documentElement.scrollWidth > window.innerWidth
            ? ['scrolls sideways']
            : []),
        ...[
            ...document.querySelectorAll<HTMLElement>(
                'sol-staff-bar :is(a, button), sol-roster-student a, li:not(sol-admin-drawer-nav li) > button, .danger'
            ),
        ]
            .filter((el) => {
                const { left, right, height } = el.getBoundingClientRect();
                const isTapped = el.matches('a, button');
                return (
                    left < 0 ||
                    right > window.innerWidth ||
                    (isTapped && height < 43.5)
                );
            })
            .map((el) => el.textContent?.trim()),
    ]);

test.describe('Staff pages', () => {
    let juniper: string;

    test.beforeEach(async ({ page }) => {
        const { uid } = await createUser(newEmail(), PASSWORD);
        const children = await seedSiblings(uid);
        juniper = children.juniper;
        await answerEverything(juniper);
        // Other specs leave a Juniper Alder too, some with other details.
        await setFirestoreDoc('students', juniper, {
            ...(await getFirestoreDoc(`students/${juniper}`)),
            last_name: 'Thistle',
        });
        await seedClass(CLASS.id, {
            name: CLASS.name,
            students: [new FirestoreRef(`students/${juniper}`)],
        });
        const admin = newEmail();
        await seedAdmin(await createUser(admin, PASSWORD));
        await new EnrollmentPage(page).loginStandalone(admin, PASSWORD);
    });

    // Off the list, so the class picker's own tests see what they expect.
    test.afterAll(() => seedClass(CLASS.id, { name: CLASS.name, live: false }));

    for (const width of [320, 390]) {
        test.describe(`on a ${width}px phone`, () => {
            test.use({ viewport: { width, height: 844 }, hasTouch: true });

            test('a class shows what staff need in an emergency', async ({
                page,
            }) => {
                await page.goto('/admin/report');
                await page.getByRole('button', { name: CLASS.name }).click();
                const student = page.locator('sol-roster-student');
                await expect(student).toHaveCount(1);
                await expect(student).toContainText(
                    'Life-threatening allergy: Bees'
                );
                await expect(student).toContainText('heron');
                for (const [name, digits] of [
                    ['Robin Alder', '3045550142'],
                    ['May Alder', '3045550118'],
                    ['Pat Rowan', '3045550117'],
                ]) {
                    await expect(
                        student.getByRole('link', { name: `Call ${name}` })
                    ).toHaveAttribute('href', `tel:${digits}`);
                }
                await expect(
                    page.getByRole('button', { name: 'View Forms' })
                ).toBeVisible();
                expect(await layoutProblems(page)).toEqual([]);
            });

            test('finding a student shows the allergy before anything is opened', async ({
                page,
            }) => {
                await page.goto('/admin/students');
                await page
                    .getByPlaceholder('Search students...')
                    .fill('juniper thistle');
                const found = page.getByRole('button', {
                    name: /Thistle, Juniper/,
                });
                await expect(found.first()).toContainText(
                    'Life-threatening allergy: Bees'
                );
                expect(await layoutProblems(page)).toEqual([]);

                await found.first().click();
                const sheet = page.frameLocator('iframe[title="Info sheet"]');
                await expect(
                    sheet.getByText('LIFE-THREATENING ALLERGIES')
                ).toBeVisible();
                await expect(
                    sheet.getByRole('link', { name: '(304) 555-0142' }).first()
                ).toHaveAttribute('href', 'tel:3045550142');
                expect(
                    await sheet
                        .locator('html')
                        .evaluate((html) => html.scrollWidth - html.clientWidth)
                ).toBeLessThanOrEqual(0);
            });

            test("the dashboard warns about allergies in today's classes", async ({
                page,
            }) => {
                // The class meets on Mondays.
                const monday = new Date();
                monday.setDate(monday.getDate() + ((8 - monday.getDay()) % 7));
                monday.setHours(12);
                await page.clock.setFixedTime(monday);
                await page.goto('/admin');
                const today = page.getByRole('region', { name: 'Today' });
                const meeting = today
                    .locator('sol-class-meeting')
                    .filter({ hasText: CLASS.name });
                await expect(meeting).toContainText(
                    '1 life-threatening allergy'
                );
                await expect(meeting).not.toContainText('Bees');
                await meeting.getByRole('button', { name: 'Roster' }).click();
                await expect(meeting).toContainText(
                    'Life-threatening allergy: Bees'
                );
                expect(await layoutProblems(page)).toEqual([]);
            });

            test('the bar leads to the main pages, and to the rest', async ({
                page,
            }) => {
                await page.goto('/admin');
                for (const [label, path] of [
                    ['Students', '/admin/students'],
                    ['Enrollments', '/admin/enrollments'],
                    ['Classes', '/admin/report'],
                ]) {
                    await staffBar(page)
                        .getByRole('link', { name: label })
                        .click();
                    await expect(page).toHaveURL(new RegExp(`${path}$`));
                    await expect(
                        staffBar(page).locator('[aria-current=page]')
                    ).toContainText(label);
                }
                await staffBar(page)
                    .getByRole('button', { name: 'Menu' })
                    .click();
                await page
                    .getByRole('button', { name: 'Enrollment', exact: true })
                    .click();
                const discounts = page.getByRole('link', { name: 'Discounts' });
                await expect(discounts).toBeInViewport();
                await discounts.click();
                await expect(page).toHaveURL(/\/admin\/discounts$/);
                expect(await layoutProblems(page)).toEqual([]);

                // Elsewhere it's out of the way, with a labeled way back.
                await page.goto('/account/manage');
                await expect(staffBar(page)).toHaveCount(0);
                await page.getByRole('link', { name: 'Staff' }).click();
                await expect(page).toHaveURL(/\/admin$/);
            });
        });
    }

    test('on a desktop the menu stays open, and the logo is our own', async ({
        page,
    }) => {
        const elsewhere: Array<string> = [];
        page.on('request', (request) => {
            if (/mountainsol\.org\/wp-content/.test(request.url()))
                elsewhere.push(request.url());
        });
        await page.goto('/admin/report');
        await expect(
            page.getByRole('link', { name: 'Admin Guide' })
        ).toBeVisible();
        await expect(staffBar(page)).toHaveCount(0);
        await page.getByRole('cell', { name: CLASS.name }).click();
        await expect(page.locator('sol-roster-student')).toContainText(
            'Life-threatening allergy: Bees'
        );
        expect(elsewhere).toEqual([]);
        await page.goto('/account/manage');
        await expect(
            page.getByRole('link', { name: 'Admin Guide' })
        ).toHaveCount(0);
    });
});

test('a parent sees nothing for staff', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const email = newEmail();
    await createUser(email, PASSWORD);
    await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
    await page.goto('/account/manage');
    await expect(page.getByText(email)).toBeVisible();
    await expect(page.getByRole('link', { name: 'Staff' })).toHaveCount(0);
    await expect(staffBar(page)).toHaveCount(0);
});
