import { test, expect, Page } from '@playwright/test';
import { latestSignInLink, listFirestoreCollection } from '../support/emulator';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import {
    answerEverything,
    createUser,
    seedClass,
    seedSiblings,
} from '../support/seed';

const PASSWORD = 'E2eTester!1';
const CREEK = { id: 'e2e-add-creek', name: 'E2E Creek Again' };
const POND = { id: 'e2e-add-pond', name: 'E2E Pond Again' };

const countOf = async (collection: string, uid: string) =>
    (await listFirestoreCollection(collection)).filter(
        ({ fields }) =>
            fields['userId'] === uid &&
            (collection !== 'enrollment' || fields['checkoutId'])
    ).length;

/** Juniper enrolled in one class, the whole way through. */
async function enrollOnce(page: Page) {
    const email = `add-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    const children = await seedSiblings(uid);
    for (const id of Object.values(children)) await answerEverything(id);
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    const isSaved = page.waitForResponse(/saveFamilyProgress/);
    await page.getByRole('checkbox', { name: 'Juniper Alder' }).click();
    await isSaved;
    await enroll.goto();
    await enroll.add(CREEK.name);
    // Everything but signing is done, so that's where it goes.
    await page.getByRole('button', { name: 'Continue' }).click();
    await enroll.expectScreen('Permissions');
    await enroll.signPermissions('Robin Alder');
    await enroll.expectScreen('Review and pay');
    await page.getByRole('button', { name: 'Enroll', exact: true }).click();
    await enroll.expectScreen('Juniper is in!');
    return { email, uid, enroll, children };
}

async function expectAdding(page: Page) {
    await expect(page).toHaveURL(/\/enroll\/classes$/);
    await expect(page.getByText('Adding a class for Juniper')).toBeVisible();
    await expect(page.getByText('Step 1 of 2: Classes')).toBeVisible();
}

test.describe('New enrollment: adding a class later', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test.beforeEach(async () => {
        await seedClass(CREEK.id, { name: CREEK.name });
        await seedClass(POND.id, { name: POND.name });
    });
    // Off the list, so the class picker's own tests see what they expect.
    test.afterAll(async () => {
        for (const { id, name } of [CREEK, POND]) {
            await seedClass(id, { name, live: false });
        }
    });

    test('the button in the email leads to picking and paying, nothing else', async ({
        page,
    }) => {
        const { uid, enroll, children } = await enrollOnce(page);
        await page.goto(`/enroll/add/${children.juniper}`);
        await expectAdding(page);
        const creek = enroll.card(CREEK.name);
        await expect(creek).toContainText('Juniper is in this');
        await expect(creek.getByRole('button', { name: /^Add/ })).toHaveCount(
            0
        );
        await enroll.add(POND.name);
        await enroll.expectFits('Adding a class');
        await page.getByRole('button', { name: 'Continue' }).click();

        await enroll.expectScreen('Review and pay');
        await expect(page.getByText('Step 2 of 2: Pay')).toBeVisible();
        await page.getByRole('button', { name: 'Enroll', exact: true }).click();
        await enroll.expectScreen('Juniper is in!');
        expect(await countOf('enrollment', uid)).toBe(2);
        expect(await countOf('signatures', uid)).toBe(1);
    });

    test('someone signed out gets a link first, and comes back to it on any device', async ({
        page,
        browser,
    }) => {
        const { email, children } = await enrollOnce(page);
        const other = await browser.newPage();
        const elsewhere = new NewEnrollmentPage(other);
        await other.goto(`/enroll/add/${children.juniper}`);
        await expect(
            other.getByRole('heading', { name: 'Save your place' })
        ).toBeVisible();
        await elsewhere.askForLink(email);
        await other.goto(await latestSignInLink(email));
        await expectAdding(other);
        await other.close();

        const again = await browser.newPage();
        await again.goto(`/enroll/add/${children.juniper}`);
        await new NewEnrollmentPage(again).signInWithPassword(email, PASSWORD);
        await expectAdding(again);
        await again.close();
    });

    test("a forwarded email doesn't open anyone else's child", async ({
        page,
        browser,
    }) => {
        const { children } = await enrollOnce(page);
        const email = `friend-${crypto.randomUUID()}@e2e.mountainsol.test`;
        await createUser(email, PASSWORD);
        const friend = await browser.newPage();
        const enroll = new NewEnrollmentPage(friend);
        await friend.goto(`/enroll/add/${children.juniper}`);
        await expect(friend.getByText('Juniper')).toHaveCount(0);
        await enroll.signInWithPassword(email, PASSWORD);
        await enroll.expectSignedInAs(email);
        await expect(friend.getByText('Juniper')).toHaveCount(0);
        await friend.close();
    });

    test("when the choice can't be saved, it never adds for an earlier child", async ({
        page,
    }) => {
        const { enroll, children } = await enrollOnce(page);
        await page.goto('/enroll/who');
        await enroll.expectScreen("Who's going?");
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await page.getByRole('checkbox', { name: 'Wren Alder' }).click();
        await isSaved;

        await page.route(/saveFamilyProgress/, (route) => route.abort());
        await page.goto(`/enroll/add/${children.juniper}`);
        await enroll.expectScreen("Who's going?");
        await expect(page.getByText('Adding a class for')).toHaveCount(0);
    });

    test('several children: the parent chooses, and a new child still needs a signature', async ({
        page,
    }) => {
        const { enroll } = await enrollOnce(page);
        await page.goto('/enroll/add');
        await enroll.expectScreen("Who's going?");
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await page.getByRole('checkbox', { name: 'Wren Alder' }).click();
        await isSaved;
        await enroll.goto();
        await enroll.add(CREEK.name);
        await page.getByRole('button', { name: 'Continue' }).click();
        await enroll.expectScreen('Permissions');
    });
});
