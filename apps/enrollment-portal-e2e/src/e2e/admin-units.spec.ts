import { expect, type Page, test } from '@playwright/test';
import {
    FirestoreRef,
    FirestoreTimestamp,
    getFirestoreDoc,
    setFirestoreDoc,
} from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { seedClass } from '../support/seed';
import { E2E_USERS } from '../support/test-users';

const STUDENT = { id: 'e2e-units-student', name: 'Wren Unitson' };
const OTHER = { id: 'e2e-units-other', name: 'Robin Unitson' };
const CLASS = { id: 'e2e-units-class', name: 'E2E Fire Class' };

const unit = (id: string) => new FirestoreRef(`units/e2e-${id}`);
const giveBack = {
    unit: unit('video'),
    recorded_date: '2026-01-01',
    // Stored by the path's name, as the student portal does.
    applied_to_path: new FirestoreRef('paths/E2E Scout'),
};

const completed = async () =>
    (await getFirestoreDoc(`students/${STUDENT.id}`))?.['completed_units'];

const seedUnitsClass = ({ live }: { live: boolean }) =>
    seedClass(CLASS.id, {
        name: CLASS.name,
        live,
        units: [unit('fire')],
        students: [STUDENT, OTHER].map(
            ({ id }) => new FirestoreRef(`students/${id}`)
        ),
    });

async function open(page: Page): Promise<void> {
    await new EnrollmentPage(page).loginStandalone(
        E2E_USERS.admin.email,
        E2E_USERS.admin.password
    );
    await page.goto('/admin/units');
}

const saveButton = (page: Page) =>
    page.getByRole('button', { name: `Save for ${STUDENT.name}`, exact: true });

async function pickStudent(page: Page): Promise<void> {
    await page.getByLabel('Student', { exact: true }).fill('unitson');
    await page.getByRole('option', { name: STUDENT.name }).click();
}

test.describe('Student units', () => {
    test.beforeEach(async () => {
        const details = { description: 'What it covers', category: 'fire' };
        await setFirestoreDoc('units', 'e2e-fire', {
            ...details,
            name: 'E2E Fire',
        });
        await setFirestoreDoc('units', 'e2e-knots', {
            ...details,
            name: 'E2E Knots',
        });
        await setFirestoreDoc('units', 'e2e-video', {
            ...details,
            name: 'E2E Video',
            is_repeatable: true,
        });
        for (const name of ['Ranger', 'Scout']) {
            await setFirestoreDoc('paths', `e2e-${name.toLowerCase()}`, {
                name: `E2E ${name}`,
                description: '',
                requirements: ['fire', 'knots', 'video'].map(unit),
            });
        }
        await setFirestoreDoc('students', STUDENT.id, {
            first_name: 'Wren',
            last_name: 'Unitson',
            grade: 4,
            // The last one was deleted since, but it's still part of the record.
            completed_units: [unit('fire'), giveBack, unit('deleted')],
        });
        await setFirestoreDoc('students', OTHER.id, {
            first_name: 'Robin',
            last_name: 'Unitson',
            grade: 4,
        });
        await seedUnitsClass({ live: true });
    });

    // Other tests count the classes families can see.
    test.afterEach(() => seedUnitsClass({ live: false }));

    test('staff add, remove and undo units, and the rest stays as it was', async ({
        page,
    }) => {
        const before = (await completed()) as Array<unknown>;
        await open(page);
        await pickStudent(page);
        const scout = page.getByRole('region', { name: 'E2E Scout' });
        await expect(scout.getByLabel('E2E Fire')).toBeChecked();
        await expect(scout).toContainText('Done for this path');

        await scout.getByLabel('E2E Fire').uncheck();
        await page.getByRole('button', { name: 'Undo changes' }).click();
        await expect(scout.getByLabel('E2E Fire')).toBeChecked();

        await scout.getByLabel('E2E Knots').check();
        await expect(
            page.getByLabel('Student', { exact: true })
        ).toBeDisabled();
        await expect(page.getByText('1 change to save')).toBeVisible();
        // The save bar leaves the menus alone, whichever one there is.
        const lastLink = page.locator('sol-admin-drawer-nav a').last();
        await lastLink.click({ trial: true });
        await page.setViewportSize({ width: 375, height: 500 });
        await page
            .locator('sol-staff-bar')
            .getByRole('button', { name: 'Menu' })
            .click({ trial: true });
        await page.getByRole('heading', { level: 1 }).scrollIntoViewIfNeeded();
        await expect(saveButton(page)).toBeInViewport({ ratio: 1 });
        await saveButton(page).click();
        await expect(page.getByText('Saved', { exact: true })).toBeVisible();

        const [fire, video, deleted] = before;
        const added = await completed();
        expect(added).toHaveLength(4);
        expect(added).toEqual(expect.arrayContaining([fire, video, deleted]));
        expect(await getFirestoreDoc(`students/${STUDENT.id}`)).toMatchObject({
            last_name: 'Unitson',
            grade: 4,
        });

        await scout.getByLabel('E2E Knots').uncheck();
        await saveButton(page).click();
        await expect(page.getByText('Saved', { exact: true })).toBeVisible();
        const after = await completed();
        expect(after).toHaveLength(3);
        expect(after).toEqual(expect.arrayContaining(before));
    });

    test('staff find a student by class, and move a give-back elective', async ({
        page,
    }) => {
        await open(page);
        await page.getByRole('radio', { name: 'By class' }).click();
        await page.getByLabel('Semester').click();
        await page.getByRole('option').first().click();
        await page.getByLabel('Class', { exact: true }).click();
        await page.getByRole('option', { name: CLASS.name }).click();
        await pickStudent(page);
        await expect(
            page.getByRole('tab', { name: 'Class units', selected: true })
        ).toBeVisible();
        await expect(page.getByLabel('E2E Knots')).toHaveCount(0);

        const video = page.getByRole('region', { name: 'E2E Video' });
        await video.getByLabel('For path').click();
        await page.getByRole('option', { name: 'E2E Ranger' }).click();
        await video.getByRole('button', { name: 'Add E2E Video' }).click();
        await saveButton(page).click();
        await expect(page.getByText('Saved', { exact: true })).toBeVisible();

        const saved = JSON.stringify(await completed());
        expect(saved).toContain('paths/E2E Ranger');
        expect(saved).not.toContain('paths/E2E Scout');
        expect(await completed()).toHaveLength(4);
    });

    test('staff mark a whole class at once, and can undo it', async ({
        page,
    }) => {
        const unitsOf = async ({ id }: { id: string }) =>
            JSON.stringify(
                (await getFirestoreDoc(`students/${id}`))?.['completed_units']
            );
        await open(page);
        await page.getByRole('radio', { name: 'By class' }).click();
        await page.getByLabel('Semester').click();
        await page.getByRole('option').first().click();
        await page.getByLabel('Class', { exact: true }).click();
        await page.getByRole('option', { name: CLASS.name }).click();

        // Wren already has the one unit this class was set up to teach.
        const fire = page.getByRole('region', { name: 'E2E Fire' });
        await expect(fire.getByLabel(STUDENT.name)).toBeDisabled();
        await fire.getByRole('button', { name: 'Mark everyone' }).click();
        await expect(fire.getByLabel(OTHER.name)).toBeChecked();
        await page.getByLabel('Add another unit this class taught').click();
        await page.getByRole('option', { name: 'E2E Knots' }).click();
        await page
            .getByRole('region', { name: 'E2E Knots' })
            .getByLabel(STUDENT.name)
            .check();
        // Changing the class now would lose the ticks.
        await expect(
            page.getByRole('combobox', { name: 'Student' })
        ).toBeDisabled();

        await page.getByRole('button', { name: 'Save for 2 students' }).click();
        await expect(page.getByText('Saved for 2 students')).toBeVisible();
        await expect(fire.getByText('Already learned')).toHaveCount(2);
        expect(await unitsOf(OTHER)).toContain('e2e-fire');
        expect(await unitsOf(OTHER)).not.toContain('e2e-knots');
        expect(await completed()).toHaveLength(4);

        await page.getByRole('button', { name: 'Undo' }).click();
        await expect(page.getByText('Undone')).toBeVisible();
        expect(await unitsOf(OTHER)).not.toContain('e2e-fire');
        // What Wren had before is still there.
        expect(await unitsOf(STUDENT)).toContain('e2e-fire');
        expect(await completed()).toHaveLength(3);
    });

    test('staff see who is close to finishing, and update them from there', async ({
        page,
    }) => {
        await open(page);
        await page.getByRole('radio', { name: 'Close to finishing' }).click();
        const scout = page.getByRole('region', { name: 'E2E Scout' });
        const wren = scout
            .getByRole('listitem')
            .filter({ has: page.getByRole('button', { name: STUDENT.name }) });
        await expect(wren).toContainText('1 unit left');
        await expect(wren).toContainText('E2E Knots');
        // Robin has nothing recorded, so nobody can say how close they are.
        await expect(scout.getByText(OTHER.name)).toHaveCount(0);

        await wren.getByRole('button', { name: STUDENT.name }).click();
        const back = page.getByRole('button', { name: 'Back to the list' });
        await expect(back).toBeFocused();
        await expect(back).toBeInViewport();
        await scout.getByLabel('E2E Knots').check();
        await expect(back).toBeDisabled();
        await saveButton(page).click();
        await expect(page.getByText('Saved', { exact: true })).toBeVisible();

        // They've finished now, so they're off the list.
        await back.click();
        await expect(page.getByText(/or fewer left/)).toBeVisible();
        await expect(page.getByText(STUDENT.name)).toHaveCount(0);
    });

    test('the dashboard asks for a class that ended, until it is marked', async ({
        page,
    }) => {
        // Taken down after it was taught, which happens too.
        const ended = {
            name: CLASS.name,
            live: false,
            units: [unit('fire')],
            end: new FirestoreTimestamp(new Date(Date.now() - 2 * 86_400_000)),
        };
        await seedClass(CLASS.id, {
            ...ended,
            students: [new FirestoreRef(`students/${OTHER.id}`)],
        });
        await open(page);
        await page.goto('/admin');
        const reminder = page
            .getByRole('listitem')
            .filter({ hasText: 'Units not marked' });
        await expect(reminder).toContainText(CLASS.name);
        await reminder.getByRole('link', { name: 'Mark units' }).click();

        await expect(
            page.getByRole('heading', { name: `Everyone in ${CLASS.name}` })
        ).toBeVisible();
        await expect(page.getByText('nobody has E2E Fire yet')).toBeVisible();
        await page.getByRole('button', { name: 'Mark everyone' }).click();
        await page.getByRole('button', { name: 'Save for 1 student' }).click();
        await expect(page.getByText('Saved for 1 student')).toBeVisible();
        await expect(
            page.getByText("This class's units are marked")
        ).toBeVisible();

        await page.goto('/admin');
        await expect(
            page.getByRole('heading', { name: 'Needs attention' })
        ).toBeVisible();
        await expect(page.getByText("We couldn't load")).toHaveCount(0);
        await expect(reminder).toHaveCount(0);
        await seedClass(CLASS.id, { ...ended, students: [] });
    });

    test('staff answer units suggested for one student', async ({ page }) => {
        const ended = {
            name: CLASS.name,
            live: false,
            units: [unit('fire'), unit('knots')],
            end: new FirestoreTimestamp(new Date(Date.now() - 2 * 86_400_000)),
        };
        await seedClass(CLASS.id, {
            ...ended,
            students: [new FirestoreRef(`students/${STUDENT.id}`)],
        });
        await open(page);
        await pickStudent(page);

        // Wren already has the other unit this class taught.
        const suggestions = page.locator('sol-suggested-units');
        await expect(suggestions.getByRole('listitem')).toHaveCount(1);
        await expect(suggestions).toContainText(CLASS.name);
        const learned = suggestions.getByRole('button', {
            name: 'Learned E2E Knots',
        });
        const didNotLearn = suggestions.getByRole('button', {
            name: "Didn't learn E2E Knots",
        });
        const undo = suggestions.getByRole('button', { name: 'Undo' });

        // Another change, not saved yet, is still there after an answer.
        const scout = page.getByRole('region', { name: 'E2E Scout' });
        await scout.getByLabel('E2E Fire').uncheck();
        await learned.click();
        await expect(suggestions).toContainText('saved as learned');
        await expect(scout.getByLabel('E2E Knots')).toBeChecked();
        await expect(scout.getByLabel('E2E Fire')).not.toBeChecked();
        await expect(page.getByText('1 change to save')).toBeVisible();
        expect(await completed()).toHaveLength(4);
        await page.getByRole('button', { name: 'Undo changes' }).click();

        await undo.click();
        await expect(learned).toBeVisible();
        expect(await completed()).toHaveLength(3);

        await didNotLearn.click();
        await expect(suggestions).toContainText('saved as not learned');
        await expect(learned).toHaveCount(0);

        // The classes aren't loaded again for each student.
        let loads = 0;
        page.on('request', (request) => {
            if (request.url().includes('getClassesForAdmin')) loads++;
        });
        await page.getByLabel('Student', { exact: true }).fill('robin unit');
        await page.getByRole('option', { name: OTHER.name }).click();
        await expect(
            page.getByRole('button', { name: `Save for ${OTHER.name}` })
        ).toBeVisible();
        await page.waitForLoadState('networkidle');
        expect(loads).toBe(0);
        await page.reload();
        await pickStudent(page);
        await expect(scout.getByLabel('E2E Knots')).not.toBeChecked();
        // Its past classes load after the student does.
        await page.waitForLoadState('networkidle');
        await expect(
            page.getByText('Suggested from their classes')
        ).toHaveCount(0);
        expect(await completed()).toHaveLength(3);
        await seedClass(CLASS.id, { ...ended, students: [] });
    });

    test('staff catch up on past classes', async ({ page }) => {
        const past = (id: string, change: Record<string, unknown>) =>
            seedClass(id, {
                live: false,
                end: new FirestoreTimestamp(
                    new Date(Date.now() - 2 * 86_400_000)
                ),
                students: [new FirestoreRef(`students/${OTHER.id}`)],
                ...change,
            });
        const cooking = 'e2e-past-cooking';
        const party = 'e2e-past-party';
        await past(cooking, { name: 'Firemaking' });
        await past(party, { name: 'Solstice Party' });
        await open(page);
        await page
            .getByRole('link', { name: 'Past classes that need units' })
            .click();

        await page
            .getByRole('button', { name: 'Choose units for Solstice Party' })
            .click();
        const save = page.getByRole('button', {
            name: 'Save, then mark students',
        });
        await expect(save).toBeDisabled();
        await page.getByRole('button', { name: 'It taught no units' }).click();
        await expect(page.getByRole('status')).toContainText(
            'Solstice Party taught no units'
        );
        await expect(
            page.getByRole('button', { name: /Solstice Party/ })
        ).toHaveCount(0);

        await page
            .getByRole('button', { name: 'Choose units for Firemaking' })
            .click();
        await page.getByLabel('Add another unit').click();
        await page.getByRole('option', { name: 'E2E Knots' }).click();
        await expect(page.getByLabel('E2E Knots')).toBeChecked();
        await save.click();

        // Straight on to marking who learned them.
        await expect(
            page.getByRole('heading', { name: 'Everyone in Firemaking' })
        ).toBeVisible();
        await page.getByRole('button', { name: 'Mark everyone' }).click();
        await page.getByRole('button', { name: 'Save for 1 student' }).click();
        await expect(page.getByText('Saved for 1 student')).toBeVisible();

        await page
            .getByRole('link', { name: 'Past classes that need units' })
            .click();
        await expect(
            page.getByRole('heading', { name: 'Past classes' })
        ).toBeVisible();
        await expect(page.getByLabel('Loading past classes')).toHaveCount(0);
        await expect(page.getByText('Firemaking')).toHaveCount(0);
        await past(cooking, { students: [] });
        await past(party, { students: [] });
    });

    test('what staff record shows on the page families see', async ({
        page,
        browser,
    }) => {
        await open(page);
        await page
            .locator('sol-admin-drawer-nav')
            .getByRole('link', { name: 'Student Units' })
            .click();
        await expect(page).toHaveURL(/\/admin\/units$/);
        await pickStudent(page);
        const link = page.getByRole('link', { name: /learning path/ });
        const address = await link.getAttribute('href');
        await page
            .getByRole('region', { name: 'E2E Scout' })
            .getByLabel('E2E Knots')
            .check();
        await saveButton(page).click();
        await expect(page.getByText('Saved', { exact: true })).toBeVisible();

        // Someone the family shared the link with, signed out.
        const visitor = await (await browser.newContext()).newPage();
        await visitor.goto(new URL(address ?? '', page.url()).href);
        await expect(
            visitor.getByRole('heading', { level: 1, name: 'Wren' })
        ).toBeVisible();
        await expect(visitor.getByText('Unitson')).toHaveCount(0);
        await expect(
            visitor.getByRole('listitem').filter({ hasText: 'E2E Knots' })
        ).toContainText('Learned');
        await visitor.context().close();
    });

    test('typing another name without choosing it keeps the same student', async ({
        page,
    }) => {
        const box = page.getByRole('combobox', { name: 'Student' });
        const heading = page.getByRole('heading', { name: STUDENT.name });
        await open(page);
        await pickStudent(page);
        await expect(heading).toBeVisible();

        // Clicking away, with a match in the list and with none.
        for (const typed of [OTHER.name, 'Nobody by this name']) {
            await box.fill(typed);
            await page.getByRole('heading', { level: 1 }).click();
            await expect(box).toHaveValue(STUDENT.name);
        }
        // Leaving with the keyboard.
        await box.fill(OTHER.name);
        await box.press('Tab');
        await expect(box).toHaveValue(STUDENT.name);
        await box.fill(OTHER.name);
        await box.press('Escape');
        await expect(box).toHaveValue(STUDENT.name);
        await expect(heading).toBeVisible();

        // Choosing does change it, everywhere.
        await box.selectText();
        await box.pressSequentially('robin');
        await page.getByRole('option', { name: OTHER.name }).click();
        await expect(box).toHaveValue(OTHER.name);
        await expect(
            page.getByRole('heading', { name: OTHER.name })
        ).toBeVisible();
        await expect(heading).toHaveCount(0);
        await expect(
            page.getByRole('button', { name: `Save for ${OTHER.name}` })
        ).toBeVisible();
    });

    test('a failed save keeps the changes', async ({ page }) => {
        await open(page);
        await pickStudent(page);
        await page.route(/updateCompletedUnits/, (route) =>
            route.request().method() === 'POST'
                ? route.abort()
                : route.continue()
        );
        const knots = page
            .getByRole('region', { name: 'E2E Scout' })
            .getByLabel('E2E Knots');
        await knots.check();
        await saveButton(page).click();
        await expect(page.getByText("That didn't save.")).toBeVisible();
        await expect(knots).toBeChecked();
        expect(await completed()).toHaveLength(3);
    });
});
