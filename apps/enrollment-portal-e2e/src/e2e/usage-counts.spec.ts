import { test, expect } from '@playwright/test';
import {
    EnrollmentPage,
    SAMPLE_MEDICAL,
    SAMPLE_STUDENT_INFO,
} from '../support/enrollment-page';
import { SEED, createUser } from '../support/seed';

test('an enrollment is counted step by step, with nothing personal', async ({
    page,
}) => {
    // Its own user: a shared one can carry a draft over from another spec.
    const email = `counts-${Date.now()}@e2e.mountainsol.test`;
    const password = 'E2eTester!1';
    await createUser(email, password);
    const counted: Array<URLSearchParams> = [];
    page.on('request', (request) => {
        const url = new URL(request.url());
        if (url.pathname === '/usage-count') counted.push(url.searchParams);
    });

    const flow = new EnrollmentPage(page);
    await flow.goto();
    await flow.selectClassByName(SEED.freeClassName);
    await flow.continue();
    const draftChecked = page.waitForResponse(/loadEnrollmentDraft/);
    await flow.signIn(email, password);
    await draftChecked;
    await flow.continue();
    await flow.chooseNewStudent();
    await flow.continue();
    await flow.fillStudentInfo(SAMPLE_STUDENT_INFO);
    await flow.continue();
    await flow.fillMedical(SAMPLE_MEDICAL);
    await flow.continue();
    await flow.signReleases();
    await flow.continue();
    await flow.submit();
    await flow.expectEnrolled();

    await expect
        .poll(() => counted.map((params) => params.get('p')))
        .toEqual([
            '/classes/enrollment',
            'enroll-classes',
            'enroll-account',
            'portal-signed-in-password',
            'enroll-student',
            'enroll-student-info',
            'enroll-medical',
            'enroll-releases',
            'enroll-confirm',
            'enroll-submitted',
            'enroll-enrolled',
        ]);
    for (const params of counted) {
        expect([...params.keys()].sort()).toEqual(
            params.has('e') ? ['e', 'p', 'rnd', 's'] : ['p', 'r', 'rnd', 's']
        );
        if (params.has('r')) expect(params.get('r')).toBe('');
    }
});

test('moving on with something missing is counted', async ({ page }) => {
    const email = `counts-errors-${Date.now()}@e2e.mountainsol.test`;
    const password = 'E2eTester!1';
    await createUser(email, password);
    const flow = new EnrollmentPage(page);
    await flow.goto();
    await flow.selectClassByName(SEED.freeClassName);
    await flow.continue();
    await flow.signIn(email, password);
    await flow.continue();
    await flow.chooseNewStudent();
    await flow.continue();

    const counted = page.waitForRequest(/p=enroll-student-info-errors&/);
    await flow.continue();
    await counted;
});
