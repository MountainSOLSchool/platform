import { expect, test } from '@playwright/test';
import {
    deleteFirestoreCollection,
    FirestoreRef,
    getFirestoreDoc,
    setFirestoreDoc,
} from '../support/emulator';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import { createUser, seedClass, seedSiblings } from '../support/seed';

const PASSWORD = 'E2eTester!1';
const CLASS = { id: 'e2e-oak-class', name: 'E2E Oak Class' };
const unit = (id: string) => new FirestoreRef(`units/e2e-oak-${id}`);
const UNITS = {
    tinder: { name: 'Fire 1.1: Tinder', category: 'fire' },
    cookfires: {
        name: 'Fire 1.2: Cookfires',
        category: 'fire',
        prereqs: [unit('tinder')],
    },
    maps: { name: 'Navigation 1.1: Maps', category: 'navigation' },
};

/** Juniper has learned one unit, and Wren none. */
test.describe('What a parent sees of the units', () => {
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test.beforeAll(async () => {
        for (const [id, details] of Object.entries(UNITS)) {
            await setFirestoreDoc('units', `e2e-oak-${id}`, {
                description: 'What it covers.',
                ...details,
            });
        }
        await setFirestoreDoc('paths', 'e2e-oak-ranger', {
            name: 'Ranger',
            description: '',
            requirements: Object.keys(UNITS).map(unit),
        });
        await seedClass(CLASS.id, {
            name: CLASS.name,
            units: [unit('cookfires')],
        });
    });
    // Off the lists that other tests count.
    test.afterAll(async () => {
        await seedClass(CLASS.id, { name: CLASS.name, live: false });
        await deleteFirestoreCollection('paths');
    });

    test('their child’s oak, and the class that comes next', async ({
        page,
    }) => {
        const email = `oak-${crypto.randomUUID()}@e2e.mountainsol.test`;
        const { uid } = await createUser(email, PASSWORD);
        const { juniper } = await seedSiblings(uid);
        await setFirestoreDoc('students', juniper, {
            ...(await getFirestoreDoc(`students/${juniper}`)),
            completed_units: [unit('tinder')],
        });
        const enroll = new NewEnrollmentPage(page);
        await enroll.goToSignIn();
        await enroll.signInWithPassword(email, PASSWORD);
        await enroll.expectSignedInAs(email);

        await enroll.goto();
        const card = enroll.card(CLASS.name);
        await expect(card).toContainText('Ready for Juniper: Cookfires');
        // Wren is just starting, and could take anything.
        await expect(card).not.toContainText('Wren');

        await page.goto('/account/students');
        const child = page.getByRole('region', { name: 'Juniper Alder' });
        await expect(child).toContainText('1 of 3 Ranger units learned');
        await expect(child).toContainText(
            `${CLASS.name} is open and teaches Cookfires, which Juniper is ready for.`
        );
        await expect(child.locator('img')).toBeVisible();
        await child.getByRole('link', { name: /learning path/ }).click();
        await expect(page).toHaveURL(/\/students\/[\w-]+\/units$/);
        await expect(
            page.getByRole('listitem').filter({ hasText: 'What it covers' })
        ).toHaveCount(3);
    });
});
