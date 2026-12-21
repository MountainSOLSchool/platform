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
}
