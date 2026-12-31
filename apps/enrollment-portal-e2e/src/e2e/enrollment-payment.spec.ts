import { test } from '@playwright/test';
import { BraintreeStub } from '../support/braintree-stub';
import {
    EnrollmentPage,
    SAMPLE_STUDENT_INFO,
    SAMPLE_MEDICAL,
} from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';
import { SEED, clearEnrollmentDrafts, createUser } from '../support/seed';

/**
 * The paid happy path, through the older enrollment. On deployed dev
 * (E2E_TARGET=dev) it's a real sale in Braintree's **sandbox**. On the emulator
 * the card form is real, and Braintree's account and the sale are made up.
 */
const isDev = process.env['E2E_TARGET'] === 'dev';

test.describe('Paid enrollment', () => {
    test.beforeEach(async () => {
        await clearEnrollmentDrafts();
    });

    test('completes a paid enrollment with a card', async ({ page }) => {
        const { email, password } = E2E_USERS.payment;
        if (!isDev) {
            await new BraintreeStub().install(page);
            await createUser(email, password);
        }
        const flow = new EnrollmentPage(page);
        await flow.goto();

        // Free class + the $25 paid add-on => $25 total => payment required.
        const addOnLabel = `${SEED.paidOptionDescription} ($${SEED.paidOptionCost})`;
        await flow.selectClassByName(SEED.freeClassName, [addOnLabel]);
        await flow.continue();
        await flow.signIn(email, password);
        await flow.continue();
        await flow.chooseNewStudent();
        await flow.continue();
        await flow.fillStudentInfo(SAMPLE_STUDENT_INFO);
        await flow.continue();
        await flow.fillMedical(SAMPLE_MEDICAL);
        await flow.continue();
        await flow.signReleases();
        await flow.continue();

        await flow.expectFinalTotal('$25.00');
        await flow.payWithSandboxCard();
        await flow.submit();
        // Braintree sandbox sale + enroll processing can run long on a cold dev
        // container, so allow more headroom than the $0 path.
        await flow.expectEnrolled(90_000);
    });
});
