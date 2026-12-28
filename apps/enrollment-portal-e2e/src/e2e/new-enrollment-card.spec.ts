import { test, expect, Page } from '@playwright/test';
import { BraintreeGateway, Environment } from 'braintree';
import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { listFirestoreCollection } from '../support/emulator';
import { EnrollmentPage } from '../support/enrollment-page';
import { NewEnrollmentPage } from '../support/new-enrollment-page';
import {
    answerEverything,
    createUser,
    seedAdmin,
    seedClass,
    seedSiblings,
} from '../support/seed';

/**
 * Pays through Braintree's real card form and sandbox, so it needs sandbox keys
 * in the root `.secret.local` and `BRAINTREE_SANDBOX_IN_EMULATOR=true`. Skipped
 * otherwise. See ai/payment-processing.md.
 */
const isSandbox = process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] === 'true';

const PASSWORD = 'E2eTester!1';
const LAND = { id: 'e2e-card-land', name: 'E2E Card Land Art' };
/** The sandbox declines charges from $2,000 to $2,999.99. */
const DECLINED_EACH = 1001;
/** Braintree refuses the same amount twice within minutes. */
const priceEach = () => Math.round(5000 + Math.random() * 40_000) / 100;
const money = (amount: number) =>
    amount.toLocaleString('en-US', { style: 'currency', currency: 'USD' });

function sandbox(): BraintreeGateway {
    const file = join(__dirname, '../../../../.secret.local');
    const keys = Object.fromEntries(
        (existsSync(file) ? readFileSync(file, 'utf8') : '')
            .split('\n')
            .map((line) => line.split(/=(.*)/s).slice(0, 2))
    );
    return new BraintreeGateway({
        environment: Environment.Sandbox,
        merchantId: keys['BRAINTREE_MERCHANT_ID'],
        publicKey: keys['BRAINTREE_PUBLIC_KEY'],
        privateKey: keys['BRAINTREE_PRIVATE_KEY'],
    });
}

const enrollmentsOf = async (uid: string) =>
    (await listFirestoreCollection('enrollment'))
        .map(({ fields }) => fields)
        .filter((e) => e['userId'] === uid && e['checkoutId']);
const payButton = (page: Page) => page.getByRole('button', { name: /^Pay \$/ });

/** Two children who only have to pay for the same class. */
async function goToPay(page: Page) {
    const email = `card-${crypto.randomUUID()}@e2e.mountainsol.test`;
    const { uid } = await createUser(email, PASSWORD);
    for (const id of Object.values(await seedSiblings(uid)))
        await answerEverything(id);
    const enroll = new NewEnrollmentPage(page);
    await enroll.goToSignIn();
    await enroll.signInWithPassword(email, PASSWORD);
    await enroll.expectSignedInAs(email);
    await enroll.goto();
    await enroll.add(LAND.name);
    await page.goto('/enroll/who');
    await enroll.expectScreen("Who's going?");
    for (const child of ['Juniper Alder', 'Wren Alder'])
        await page.getByRole('checkbox', { name: child }).click();
    for (const child of ['Juniper', 'Wren']) {
        const isSaved = page.waitForResponse(/saveFamilyProgress/);
        await enroll.choose(LAND.name, child);
        await isSaved;
    }
    await page.getByRole('button', { name: 'Continue' }).click();
    await page.getByRole('link', { name: 'Next: permissions' }).click();
    await enroll.expectScreen('Permissions');
    await enroll.signPermissions('Robin Alder');
    await enroll.expectScreen('Review and pay');
    return { uid };
}

const enterCard = (page: Page) => new EnrollmentPage(page).payWithSandboxCard();
const useSameCard = (page: Page) =>
    page
        .locator('.braintree-method', { hasText: 'Ending in 1111' })
        .first()
        .click();

test.describe('New enrollment: paying with a real card form', () => {
    test.skip(!isSandbox, 'Needs Braintree sandbox keys');
    // The sandbox takes a few seconds to answer each time.
    test.describe.configure({ timeout: 180_000 });
    test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

    test.afterAll(() => seedClass(LAND.id, { name: LAND.name, live: false }));

    test('declined, then a new price, then paid once for two children', async ({
        page,
        browser,
    }) => {
        await seedClass(LAND.id, { name: LAND.name, cost: DECLINED_EACH });
        const { uid } = await goToPay(page);
        const alert = page.locator('.problems');
        await expect(payButton(page)).toHaveText(/Pay \$2,002/);
        await enterCard(page);
        await payButton(page).click();
        await expect(alert).toContainText("Your payment didn't go through", {
            timeout: 30_000,
        });
        expect(await enrollmentsOf(uid)).toEqual([]);

        const each = priceEach();
        await seedClass(LAND.id, { name: LAND.name, cost: each });
        // It's shown, but Braintree doesn't select it again.
        await payButton(page).click();
        await expect(alert).toContainText("tap your card if it's shown");
        await useSameCard(page);
        await payButton(page).click();
        await expect(alert).toContainText('The price changed', {
            timeout: 30_000,
        });
        await expect(payButton(page)).toHaveText(
            new RegExp(
                money(each * 2)
                    .replace(/[$.]/g, '\\$&')
                    .replace('\\.00', '')
            )
        );
        expect(await enrollmentsOf(uid)).toEqual([]);

        await useSameCard(page);
        await payButton(page).click();
        await expect(
            page.getByRole('heading', { name: 'Juniper and Wren are in!' })
        ).toBeVisible({ timeout: 60_000 });

        const saved = await enrollmentsOf(uid);
        expect(saved).toHaveLength(2);
        const [transactionId] = saved.map((e) => e['transactionId'] as string);
        expect(saved.every((e) => e['transactionId'] === transactionId)).toBe(
            true
        );
        expect(saved.map((e) => e['finalCost'])).toEqual([each, each]);
        const gateway = sandbox();
        const paid = await gateway.transaction.find(transactionId);
        expect(Number(paid.amount)).toBeCloseTo(each * 2, 2);
        expect(paid.status).toBe('submitted_for_settlement');

        // Refunding one child, as staff would.
        const office = await browser.newPage();
        const admin = `card-admin-${crypto.randomUUID()}@e2e.mountainsol.test`;
        await seedAdmin(await createUser(admin, PASSWORD));
        await new EnrollmentPage(office).loginStandalone(admin, PASSWORD);
        const refundWren = async () => {
            await office.goto('/admin/enrollments');
            const row = office
                .getByRole('row')
                .filter({ hasText: /^\s*\d+\s*content_copy\s*Wren Alder/ })
                .filter({ hasText: each.toFixed(2) });
            await row.getByRole('button', { name: /revoke/i }).click();
            const dialog = office.getByRole('dialog');
            await dialog.getByRole('checkbox').first().check();
            await expect(dialog.getByRole('spinbutton')).toHaveValue(
                new RegExp(`^${each}`)
            );
            const answered = office.waitForResponse(
                (r) =>
                    /revokeEnrollment/i.test(r.url()) &&
                    r.request().method() === 'POST'
            );
            await dialog
                .getByRole('button', { name: /revoke & refund/i })
                .click();
            return (await (await answered).json()).data;
        };
        expect(await refundWren()).toEqual({
            refused: { reason: 'notSettled', isPaymentShared: true },
        });
        await expect(office.getByRole('alert')).toContainText(
            "It's too soon to refund this"
        );
        expect(
            (await enrollmentsOf(uid)).every((e) => e['status'] === 'enrolled')
        ).toBe(true);

        await gateway.testing.settle(transactionId);
        expect(await refundWren()).toMatchObject({
            success: true,
            refunded: true,
        });
        const [refundId] = (await gateway.transaction.find(transactionId))
            .refundIds as Array<string>;
        const refund = await gateway.transaction.find(refundId);
        expect(Number(refund.amount)).toBeCloseTo(each, 2);
        expect(
            (await enrollmentsOf(uid)).map((e) => e['status']).sort()
        ).toEqual(['enrolled', 'revoked']);
        await office.close();
    });

    test('an answer lost after paying is not charged again', async ({
        page,
    }) => {
        const each = priceEach();
        await seedClass(LAND.id, { name: LAND.name, cost: each });
        const { uid } = await goToPay(page);
        await enterCard(page);
        await page.route(/\/checkout$/, async (route) => {
            await route.fetch();
            await route.abort();
        });
        await payButton(page).click();
        await expect(page.locator('.problems')).toContainText(
            "can't tell if your payment",
            { timeout: 60_000 }
        );
        await page.unroute(/\/checkout$/);
        await useSameCard(page);
        await payButton(page).click();
        await expect(
            page.getByRole('heading', { name: 'Juniper and Wren are in!' })
        ).toBeVisible({ timeout: 60_000 });

        const saved = await enrollmentsOf(uid);
        expect(saved).toHaveLength(2);
        const charges: Array<string> = [];
        await new Promise<void>((resolve, reject) =>
            sandbox()
                .transaction.search((search) => {
                    search
                        .amount()
                        .is(((Math.round(each * 100) * 2) / 100).toFixed(2));
                    search.createdAt().min(new Date(Date.now() - 600_000));
                })
                .on('data', ({ id }: { id: string }) => charges.push(id))
                .on('error', reject)
                .on('end', () => resolve())
                .resume()
        );
        expect(charges).toEqual([saved[0]['transactionId']]);
    });
});
