import type { Clip } from '../model';
import { drawCover, type Picture } from './draw';
import {
    closeVideo,
    loadImage,
    loadImageBlob,
    openVideo,
    seek,
} from './elements';
import { loadMedia } from './storage';

/** One picture of a clip, to draw on again and again. */
export async function openStill(
    clip: Clip,
    localTime: number,
    { width, height }: { width: number; height: number }
): Promise<Picture | undefined> {
    if (clip.kind === 'photo' && clip.src) {
        return loadImage(clip.src);
    }
    const blob = clip.key ? await loadMedia(clip.key) : undefined;
    if (!blob || clip.kind === 'photo') {
        return blob && loadImageBlob(blob);
    }
    const video = await openVideo(blob);
    if (!video) {
        return undefined;
    }
    try {
        await seek(video, clip.start + localTime);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        if (!context) {
            return undefined;
        }
        drawCover(context, video, { x: 0, y: 0, width, height });
        return canvas;
    } finally {
        // Phones only open a few videos at a time.
        closeVideo(video);
    }
}

/** iPhones free a canvas only once it is empty. */
export function closeStill(still: Picture | undefined): void {
    if (still instanceof HTMLCanvasElement) {
        still.width = still.height = 0;
    }
}
