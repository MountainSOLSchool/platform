import { test, expect, Page } from '@playwright/test';
import { getFirestoreDoc } from '../support/emulator';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { answerEverything, createUser, seedSiblings } from '../support/seed';

const PASSWORD = 'E2eTester!1';
const PARTS = [
    'About you',
    'Home address',
    'Parents and guardians',
    "If we can't reach you",
    'Picking up',
    'Doctor and insurance',
    'About Juniper',
    "Juniper's health",
    'Juniper outdoors and in photos',
];

const card = (page: Page, title: string) =>
    page.getByRole('listitem').filter({
        has: page.getByRole('heading', { name: title, exact: true }),
    });
const stillCorrect = (page: Page, title: string) =>
    card(page, title).getByRole('button', { name: 'Still correct' });

/** Signed in with one child going, whose details are this old. */
async function signIn(
    page: Page,
    yearsSinceReview: number,
    { isSiblingNewer = false } = {}
) {
    const email = `review-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const children = await seedSiblings(uid);
    await answerEverything(children.juniper, { yearsSinceReview });
    // The family's version is whichever was checked last.
    if (isSiblingNewer) await answerEverything(children.wren);
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    const isSaved = page.waitForResponse(/saveFamilyProgress/);
    await page.getByRole('checkbox', { name: 'Juniper Alder' }).click();
    await isSaved;
    await page.getByRole('button', { name: 'Continue' }).click();
    await enroll.expectScreen('Your details');
    return { enroll, children };
}

test.describe('New enrollment: two-year review', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test('a parent goes through everything on file in one list', async ({
        page,
    }) => {
        const { enroll } = await signIn(page, 3);
        await expect(page.getByText("It's been about two years")).toBeVisible();
        await expect(
            page.getByRole('button', { name: '9 left to check' })
        ).toBeVisible();
        // What a short summary would leave out.
        const health = card(page, "Juniper's health");
        await expect(health).toContainText('Weight, pounds61');
        await expect(health).toContainText('MedicationNone');
        await expect(card(page, 'About Juniper')).toContainText(
            'Pronounsshe/her'
        );

        for (const [index, title] of PARTS.entries()) {
            await stillCorrect(page, title).click();
            await expect(stillCorrect(page, title)).toHaveCount(0);
            await expect(card(page, title)).toContainText('Done');
            const next = PARTS[index + 1];
            if (next) {
                await expect(
                    page.getByRole('heading', { name: next, exact: true })
                ).toBeFocused();
            }
        }
        await page.getByRole('link', { name: 'Next: permissions' }).click();
        await enroll.expectScreen('Permissions');
    });

    test('stopping halfway keeps what was checked, and a change counts', async ({
        page,
    }) => {
        const { enroll, children } = await signIn(page, 3);
        await stillCorrect(page, 'Home address').click();
        await expect(card(page, 'Home address')).toContainText('Done');
        await page.reload();
        await expect(card(page, 'Home address')).toContainText('Done');
        await expect(stillCorrect(page, 'About you')).toBeVisible();

        await card(page, "Juniper's health")
            .getByRole('link', { name: "Change: Juniper's health" })
            .click();
        await enroll.expectScreen("Juniper's health");
        await page.getByLabel('Weight, pounds').fill('72');
        await enroll.save();
        // Back to the list, not into a form for the next part.
        await enroll.expectScreen('Your details');
        await expect(card(page, "Juniper's health")).toContainText('Done');
        await expect(
            page.getByRole('button', { name: '7 left to check' })
        ).toBeVisible();
        expect(
            await getFirestoreDoc(`students/${children.juniper}`)
        ).toMatchObject({ weightPounds: 72 });
    });

    test("a child's own pickup people are part of what's checked", async ({
        page,
    }) => {
        await signIn(page, 3, { isSiblingNewer: true });
        const pickup = card(page, 'Picking up');
        await expect(pickup).toContainText('Grandpa Joe');
        await expect(
            pickup.getByRole('heading', { name: "Juniper's are different" })
        ).toBeVisible();
        await expect(pickup).toContainText('Pat Rowan');
        await expect(
            card(page, 'Home address').getByText('are different')
        ).toHaveCount(0);
    });

    test('permissions wait for the review', async ({ page }) => {
        const { enroll } = await signIn(page, 3);
        await page.goto('/enroll/permissions');
        await enroll.expectScreen('Finish your details first');
    });

    test("nobody is asked when it hasn't been two years", async ({ page }) => {
        await signIn(page, 1);
        await expect(
            page.getByRole('button', { name: 'Still correct' })
        ).toHaveCount(0);
        await expect(
            page.getByRole('link', { name: 'Next: permissions' })
        ).toBeVisible();
    });

    test('a lost connection is explained, and nothing counts as checked', async ({
        page,
    }) => {
        await signIn(page, 3);
        await page.route(/saveFamilyProgress/, (route) => route.abort());
        await stillCorrect(page, 'About you').click();
        await expect(page.getByRole('alert')).toContainText(
            "We couldn't save that"
        );
        await expect(stillCorrect(page, 'About you')).toBeEnabled();
    });

    for (const width of [320, 1280]) {
        test(`fits ${width}px`, async ({ page }) => {
            const { enroll } = await signIn(page, 3);
            await page.setViewportSize({ width, height: 844 });
            await enroll.expectFits('Review');
        });
    }
});
