import { expect, Page, test } from '@playwright/test';
import { EnrollmentPage } from '../support/enrollment-page';
import { createUser, SEED, seedAdmin } from '../support/seed';

const PASSWORD = 'E2eTester!1';

test.beforeEach(async ({ page }) => {
    const email = `photo-${crypto.randomUUID()}@e2e.mountainsol.test`;
    await seedAdmin(await createUser(email, PASSWORD));
    await new EnrollmentPage(page).loginStandalone(email, PASSWORD);
    await page.goto(
        `/admin/classes/management/create?semesterId=${SEED.semesterId}`
    );
});

/** Noise doesn't compress, so a big one is well over the 5 MB limit. */
const makePhoto = async (
    page: Page,
    type: string,
    [width, height]: [number, number]
) =>
    Buffer.from(
        await page.evaluate(
            ([type, width, height]) => {
                const canvas = document.createElement('canvas');
                [canvas.width, canvas.height] = [width, height];
                const context = canvas.getContext('2d')!;
                const image = context.createImageData(width, height);
                const pixels = new Uint32Array(image.data.buffer);
                for (let i = 0; i < pixels.length; i++) {
                    pixels[i] = 0xff000000 | (Math.random() * 0xffffff);
                }
                context.putImageData(image, 0, 0);
                return canvas.toDataURL(type).split(',')[1];
            },
            [type, width, height] as const
        ),
        'base64'
    );
const choose = (page: Page, mimeType: string, buffer: Buffer) =>
    page
        .locator('sol-image-upload input[type=file]')
        .setInputFiles({ name: 'creek', mimeType, buffer });
const preview = (page: Page) => page.locator('sol-image-upload img');

test('a photo straight from a camera is made smaller', async ({ page }) => {
    const photo = await makePhoto(page, 'image/png', [3000, 2000]);
    expect(photo.length).toBeGreaterThan(5 * 1024 * 1024);
    // Held back, as on a slow computer, so the wait can be seen.
    await page.evaluate(() => {
        const read = window.createImageBitmap.bind(window);
        const waiting = new Promise<void>((resolve) =>
            addEventListener('e2e-continue', () => resolve(), { once: true })
        );
        window.createImageBitmap = (async (...args: [ImageBitmapSource]) => {
            await waiting;
            return read(...args);
        }) as typeof window.createImageBitmap;
    });
    await choose(page, 'image/png', photo);
    await expect(page.getByText('Getting the photo ready')).toBeVisible();
    await expect(
        page.getByRole('button', { name: 'Create Class' })
    ).toBeDisabled();
    await page.evaluate(() => dispatchEvent(new Event('e2e-continue')));
    await expect(page.getByText('Getting the photo ready')).toHaveCount(0);
    await expect(
        page.getByRole('button', { name: 'Create Class' })
    ).toBeEnabled();
    await expect(preview(page)).toHaveAttribute('src', /^data:image\/jpeg/);
    expect(
        await preview(page).evaluate((img: HTMLImageElement) => [
            img.naturalWidth,
            img.naturalHeight,
        ])
    ).toEqual([1600, 1067]);
});

test('even a small photo loses its HDR layer and what else it carries', async ({
    page,
}) => {
    const plain = await makePhoto(page, 'image/jpeg', [40, 30]);
    const note = Buffer.from('http://ns.adobe.com/hdr-gain-map/1.0/');
    const size = Buffer.alloc(2);
    size.writeUInt16BE(note.length + 2);
    const start = plain.subarray(0, 2);
    const hdr = Buffer.concat([
        start,
        Buffer.from([0xff, 0xe1]),
        size,
        note,
        plain.subarray(2),
    ]);
    await choose(page, 'image/jpeg', hdr);
    await expect(preview(page)).toBeVisible();
    const src = (await preview(page).getAttribute('src')) ?? '';
    const kept = Buffer.from(src.split(',')[1], 'base64');
    expect(kept.subarray(0, 2)).toEqual(start);
    expect(kept.includes(note)).toBe(false);
});

test('a photo that cannot be read is explained', async ({ page }) => {
    await choose(page, 'image/heic', Buffer.from('not a photo'));
    await expect(page.locator('sol-image-upload')).toContainText(
        "We couldn't read this photo"
    );
    await expect(preview(page)).toHaveCount(0);
});
