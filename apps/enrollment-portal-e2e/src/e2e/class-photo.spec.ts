import { expect, test } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import { createUser, SEED, seedAdmin } from '../support/seed';

const PASSWORD = 'E2eTester!1';

test('a photo straight from a camera is made smaller', async ({ page }) => {
    const email = `photo-${crypto.randomUUID()}@e2e.mountainsol.test`;
    await seedAdmin(await createUser(email, PASSWORD));
    await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
    await page.goto(
        `/admin/classes/management/create?semesterId=${SEED.semesterId}`
    );

    // Noise doesn't compress, so this is well over the 5 MB limit.
    const photo = await page.evaluate(async () => {
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = [3000, 2000];
        const context = canvas.getContext('2d')!;
        const image = context.createImageData(3000, 2000);
        const pixels = new Uint32Array(image.data.buffer);
        for (let i = 0; i < pixels.length; i++) {
            pixels[i] = 0xff000000 | (Math.random() * 0xffffff);
        }
        context.putImageData(image, 0, 0);
        return canvas.toDataURL('image/png').split(',')[1];
    });
    const buffer = Buffer.from(photo, 'base64');
    expect(buffer.length).toBeGreaterThan(5 * 1024 * 1024);
    await page
        .locator('sol-image-upload input[type=file]')
        .setInputFiles({ name: 'creek.png', mimeType: 'image/png', buffer });

    const preview = page.getByRole('img', { name: /preview|image/i }).first();
    await expect(preview).toHaveAttribute('src', /^data:image\/jpeg/);
    expect(
        await preview.evaluate((img: HTMLImageElement) => [
            img.naturalWidth,
            img.naturalHeight,
        ])
    ).toEqual([1600, 1067]);
});
