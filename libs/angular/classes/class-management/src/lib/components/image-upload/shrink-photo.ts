/** Sharp on the widest place we show one, on the sharpest phones. */
const LONGEST_SIDE = 1600;
const QUALITY = 0.82;

/**
 * Phone cameras make photos of many megabytes, and families would download each
 * one. Animations are left alone, and so is anything we can't make smaller.
 */
export async function shrinkPhoto(file: File): Promise<File> {
    if (file.type === 'image/gif') return file;
    try {
        const photo = await createImageBitmap(file);
        const scale = Math.min(
            1,
            LONGEST_SIDE / Math.max(photo.width, photo.height)
        );
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(photo.width * scale);
        canvas.height = Math.round(photo.height * scale);
        const context = canvas.getContext('2d');
        if (!context) return file;
        // JPEG has no see-through parts; they'd turn black.
        context.fillStyle = '#fff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(photo, 0, 0, canvas.width, canvas.height);
        photo.close();
        const small = await new Promise<Blob | null>((resolve) =>
            canvas.toBlob(resolve, 'image/jpeg', QUALITY)
        );
        return small && small.size < file.size
            ? new File([small], file.name.replace(/\.\w+$/, '') + '.jpeg', {
                  type: 'image/jpeg',
              })
            : file;
    } catch {
        return file;
    }
}
