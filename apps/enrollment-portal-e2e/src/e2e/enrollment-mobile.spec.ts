import { test, expect } from '@playwright/test';
import {
    EnrollmentPage,
    SAMPLE_MEDICAL,
    SAMPLE_STUDENT_INFO,
} from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';
import { SEED, clearEnrollmentDrafts } from '../support/seed';
import { listFirestoreCollection } from '../support/emulator';

/**
 * Phone-size coverage. Before this spec, the "My child does not need
 * medication" answer sat entirely off-screen on every phone width, so the only
 * answer a parent could tap was the one authorizing medication.
 */
test.describe('Enrollment on a phone', () => {
    test.use({ hasTouch: true, isMobile: true });

    test.beforeEach(async () => {
        await clearEnrollmentDrafts();
    });

    async function goToStudentInfo(flow: EnrollmentPage): Promise<void> {
        await flow.goto();
        await flow.selectClassByName(SEED.freeClassName);
        await flow.continue();
        await flow.signIn(E2E_USERS.fresh.email, E2E_USERS.fresh.password);
        await flow.continue();
        await flow.chooseNewStudent();
        await flow.continue();
        await flow.waitForStepScroll();
    }

    for (const width of [320, 390, 430]) {
        test(`every answer is reachable at ${width}px`, async ({ page }) => {
            await page.setViewportSize({ width, height: 844 });
            const flow = new EnrollmentPage(page);
            await goToStudentInfo(flow);

            await flow.expectAllOptionsReachable('Privacy and Protectants');
            await flow.expectAllOptionsReachable('Parents and Guardians');
            await flow.continue();
            await flow.expectAllOptionsReachable('Student Health Information');
        });
    }

    test('a "no allergy, no medication" answer reaches the saved student', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const lastName = `Phone${Date.now()}`;
        const flow = new EnrollmentPage(page);
        await goToStudentInfo(flow);
        await flow.fillStudentInfo({ ...SAMPLE_STUDENT_INFO, lastName });
        await flow.continue();
        // Fills everything, answering "yes" to both; then change both by touch.
        await flow.fillMedical(SAMPLE_MEDICAL);
        await flow.tapVisibleOption(
            'My child does not have a life-threatening allergy'
        );
        await flow.tapVisibleOption('My child does not need medication.');
        await flow.continue();
        await flow.signReleases();
        await flow.continue();
        await flow.submit();
        await flow.expectEnrolled();

        const student = (await listFirestoreCollection('students')).find(
            ({ fields }) => fields['last_name'] === lastName
        );
        expect(student?.fields).toMatchObject({
            has_life_threatening_allergies: false,
            authorized_to_administer_meds: 'No',
        });
    });

    test('a choice tapped right after fixing a field is not lost', async ({
        page,
    }) => {
        await page.setViewportSize({ width: 390, height: 844 });
        const flow = new EnrollmentPage(page);
        await goToStudentInfo(flow);
        await flow.continue();
        await flow.continue();
        // Back to Medical, where every empty field now shows an error.
        await page.getByRole('button', { name: 'Previous' }).click();
        await flow.waitForStepScroll();
        await flow.openPanel('Student Health Information');
        await page.locator('input#insuranceNo').fill('INS-1');
        // The first tap both leaves the field and picks the answer. If the
        // field's error only clears on leaving, the page shifts mid-tap.
        await flow.tapVisibleOption(
            'My child does not have a life-threatening allergy'
        );
    });
});
