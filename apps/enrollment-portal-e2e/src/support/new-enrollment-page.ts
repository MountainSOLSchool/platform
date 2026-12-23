import { expect, Locator, Page } from '@playwright/test';

/** Page object for the new enrollment at /enroll (libs/angular/classes/enroll). */
export class NewEnrollmentPage {
    constructor(private readonly page: Page) {}

    async goto(): Promise<void> {
        await this.page.goto('/enroll', { waitUntil: 'domcontentloaded' });
        await expect(this.cards().first()).toBeVisible();
    }

    cards(): Locator {
        return this.page.locator('sol-enroll-class-card');
    }

    card(title: string): Locator {
        return this.cards().filter({
            has: this.page.getByRole('heading', { name: title, exact: true }),
        });
    }

    async add(title: string): Promise<void> {
        await this.page
            .getByRole('button', { name: `Add ${title}`, exact: true })
            .click();
        await expect(
            this.page.getByRole('button', { name: `Remove ${title}` })
        ).toBeVisible();
    }

    async remove(title: string): Promise<void> {
        await this.page
            .getByRole('button', { name: `Remove ${title}` })
            .click();
    }

    /** The settled total in the bar at the bottom of the screen. */
    async expectTotal(total: string): Promise<void> {
        await expect(
            this.page.locator('.bar strong:not(.updating)')
        ).toHaveText(total);
    }

    async goToSignIn(): Promise<void> {
        await this.page.goto('/enroll/sign-in', {
            waitUntil: 'domcontentloaded',
        });
        await expect(
            this.page.getByRole('heading', { name: 'Save your place' })
        ).toBeVisible();
    }

    async askForLink(email: string): Promise<void> {
        await this.page.getByLabel('Email').fill(email);
        await this.page
            .getByRole('button', { name: 'Email me a sign-in link' })
            .click();
        await expect(
            this.page.getByRole('heading', { name: 'Check your email' })
        ).toBeVisible();
    }

    async signInWithPassword(email: string, password: string): Promise<void> {
        await this.page
            .getByRole('button', { name: 'Use my password' })
            .click();
        await this.page.getByLabel('Email').fill(email);
        await this.page.getByLabel('Password').fill(password);
        await this.page
            .getByRole('button', { name: 'Sign in', exact: true })
            .click();
    }

    /** Fills in the emulator's stand-in for Google's own window. */
    async chooseGoogleAccount(button: string, email: string): Promise<void> {
        const opened = this.page.waitForEvent('popup');
        await this.page.getByRole('button', { name: button }).click();
        const popup = await opened;
        await expect(async () => {
            // Ignored until the window's own script has loaded.
            await popup.getByText('Add new account').click({ timeout: 1000 });
            await expect(popup.locator('#email-input')).toBeVisible({
                timeout: 1000,
            });
        }).toPass({ timeout: 10_000 });
        await popup.locator('#email-input').fill(email);
        await popup.locator('#sign-in').click();
    }

    async expectSignedInAs(email: string): Promise<void> {
        await expect(this.page).toHaveURL(/\/enroll\/who$/);
        await expect(
            this.page.getByText(`Signed in as ${email}.`)
        ).toBeVisible();
    }

    async expectAskedIfNew(email: string): Promise<void> {
        await expect(
            this.page.getByRole('heading', { name: 'Is this your first time?' })
        ).toBeVisible();
        await expect(this.page.getByText(email)).toBeVisible();
    }

    async save(): Promise<void> {
        await this.page
            .getByRole('button', { name: 'Save and continue' })
            .click();
    }

    async expectScreen(title: string): Promise<void> {
        await expect(
            this.page.getByRole('heading', { level: 1, name: title })
        ).toBeVisible();
        await expect(this.page.getByText('Loading your details')).toHaveCount(
            0
        );
    }

    async signPermissions(name: string): Promise<void> {
        const boxes = this.page.getByRole('checkbox', {
            name: 'I have read this and agree',
        });
        await expect(boxes).toHaveCount(2);
        for (const box of await boxes.all()) await box.click();
        await this.page.getByLabel('Sign once by typing').fill(name);
        await this.page
            .getByRole('button', { name: 'Sign and continue' })
            .click();
    }

    /** Taps an answer to a question that has a few to choose from. */
    async choose(question: string, answer: string): Promise<void> {
        const button = this.page
            .getByRole('group', { name: question })
            .getByRole('button', { name: answer, exact: true });
        await button.click();
        await expect(button).toHaveAttribute('aria-pressed', 'true');
    }

    async fillBirthday(
        month: string,
        day: string,
        year: string
    ): Promise<void> {
        await this.page.getByLabel('Month').fill(month);
        await this.page.getByLabel('Day', { exact: true }).fill(day);
        await this.page.getByLabel('Year').fill(year);
    }

    /** Boxes for one person, such as "Emergency contact 2". */
    person(title: string): Locator {
        return this.page.getByRole('group', { name: title });
    }

    async fillPerson(
        title: string,
        answers: Record<string, string>
    ): Promise<void> {
        for (const [label, answer] of Object.entries(answers)) {
            await this.person(title).getByLabel(label).fill(answer);
        }
    }

    /** Nothing off the side, and nothing too small to tap or read. */
    async expectFits(where: string): Promise<void> {
        const faults = await this.page.evaluate(() => {
            const all = (selector: string) =>
                [...document.querySelectorAll(selector)].map((element) => ({
                    element,
                    name: element.textContent?.trim(),
                }));
            return {
                wide: document.documentElement.scrollWidth - window.innerWidth,
                small: all(
                    'sol-enroll-shell button, sol-enroll-shell .page a, sol-enroll-shell .bar a'
                )
                    .filter(
                        ({ element }) =>
                            element.getBoundingClientRect().height < 44
                    )
                    .map(({ name }) => name),
                tinyBoxes: all(
                    'sol-enroll-shell input, sol-enroll-shell textarea'
                ).filter(
                    ({ element }) =>
                        parseFloat(getComputedStyle(element).fontSize) < 16
                ).length,
            };
        });
        expect({ where, ...faults }).toEqual({
            where,
            wide: 0,
            small: [],
            tinyBoxes: 0,
        });
    }
}
