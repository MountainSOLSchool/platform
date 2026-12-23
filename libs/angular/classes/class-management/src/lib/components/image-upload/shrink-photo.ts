/** Sharp on the widest place we show one, on the sharpest phones. */
const LONGEST_SIDE = 1600;
const QUALITY = 0.82;

/**
 * Phone cameras make photos of many megabytes, and families would download each
 * one. Always made again, even when it's small: that drops the HDR layer, which
 * glows brighter than the page around it, and the place the photo was taken.
 *
 * GIFs are left alone, to keep them moving. Fails when a photo can't be read.
 */
export async function shrinkPhoto(file: File): Promise<File> {
    if (file.type === 'image/gif') return file;
    const photo = await createImageBitmap(file, {
        // The new photo has no note saying which way up it goes.
        imageOrientation: 'from-image',
    });
    const scale = Math.min(
        1,
        LONGEST_SIDE / Math.max(photo.width, photo.height)
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(photo.width * scale));
    canvas.height = Math.max(1, Math.round(photo.height * scale));
    const context = canvas.getContext('2d', { colorSpace: 'srgb' });
    if (!context) throw new Error('No canvas');
    // JPEG has no see-through parts; they'd turn black.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.imageSmoothingQuality = 'high';
    context.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();
    const small = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', QUALITY)
    );
    if (!small) throw new Error('No photo came out');
    return new File([small], `${file.name.replace(/\.\w+$/, '')}.jpeg`, {
        type: 'image/jpeg',
    });
}
