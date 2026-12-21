import { test, expect, Page } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import { E2E_USERS } from '../support/test-users';
import {
    SEED,
    clearEnrollmentDrafts,
    seedReturningStudent,
} from '../support/seed';
import {
    getFirestoreDoc,
    setFirestoreDoc,
    signInTestUser,
} from '../support/emulator';

const { email, password } = E2E_USERS.returning;

/** Leaving partway through an enrollment and coming back to it. */
test.describe('Enrollment drafts', () => {
    test.beforeEach(async () => {
        await clearEnrollmentDrafts();
        const { uid } = await signInTestUser(email, password);
        await seedReturningStudent(uid);
    });

    async function goToStudentInfo(flow: EnrollmentPage): Promise<void> {
        await flow.goto();
        await flow.selectClassByName(SEED.freeClassName);
        await flow.continue();
        await flow.signIn(email, password);
        await flow.continue();
        await flow.chooseExistingStudent(SEED.returningStudentName);
        await flow.continue();
    }

    /** After a reload the wizard restarts at step 1, still signed in. */
    async function reloadToStudentInfo(
        page: Page,
        flow: EnrollmentPage
    ): Promise<void> {
        const studentLoaded = page.waitForResponse(
            (response) =>
                response.url().includes('getMyStudent') && response.ok()
        );
        await page.reload({ waitUntil: 'domcontentloaded' });
        await studentLoaded;
        await flow.continue();
        await flow.continue();
        await flow.continue();
    }

    test('classes picked before sign-in beat the ones in an old draft', async ({
        browser,
        page,
    }) => {
        const earlier = await browser.newContext();
        const earlierFlow = new EnrollmentPage(await earlier.newPage());
        await earlierFlow.goto();
        await earlierFlow.selectClassByName(SEED.freeClassName);
        await earlierFlow.continue();
        const saved = earlierFlow.waitForDraftSaved(SEED.returningStudentId);
        await earlierFlow.signIn(email, password);
        await earlierFlow.continue();
        await earlierFlow.chooseExistingStudent(SEED.returningStudentName);
        await saved;
        await earlier.close();

        const flow = new EnrollmentPage(page);
        await flow.goto();
        await flow.selectClassByName(SEED.paidClassName);
        await flow.continue();
        await flow.signIn(email, password);
        await expect(
            page.getByText('We loaded your enrollment information')
        ).toBeVisible();
        await page.getByRole('button', { name: 'Previous' }).click();
        await flow.expectSelectedClasses([SEED.paidClassName]);
    });

    test('an old draft still restores its classes when none were picked', async ({
        page,
    }) => {
        const flow = new EnrollmentPage(page);
        await goToStudentInfo(flow);
        await flow.changeSchool('Anything');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await flow.expectSelectedClasses([SEED.freeClassName]);
    });

    test('edits to an existing student survive a reload and save', async ({
        page,
    }) => {
        const flow = new EnrollmentPage(page);
        await goToStudentInfo(flow);
        await expect(page.locator('input#school')).toHaveValue(
            SEED.returningStudentSchool
        );
        await flow.changeSchool('New School');

        await reloadToStudentInfo(page, flow);
        await expect(page.locator('input#school')).toHaveValue('New School');

        await flow.continue();
        await flow.continue();
        await flow.signReleases();
        await flow.continue();
        await flow.submit();
        await flow.expectEnrolled();
        expect(
            await getFirestoreDoc(`students/${SEED.returningStudentId}`)
        ).toMatchObject({ school: 'New School' });
    });

    test('resuming keeps newer saved details the parent did not edit', async ({
        page,
    }) => {
        const flow = new EnrollmentPage(page);
        await goToStudentInfo(flow);
        await flow.changeSchool('New School');

        // Someone else updates the student while this draft sits unfinished.
        const student = await getFirestoreDoc(
            `students/${SEED.returningStudentId}`
        );
        await setFirestoreDoc('students', SEED.returningStudentId, {
            ...student,
            pronouns: 'she/her',
        });

        await reloadToStudentInfo(page, flow);
        await expect(page.locator('input#school')).toHaveValue('New School');
        await expect(page.locator('input#pronouns')).toHaveValue('she/her');
    });
});
