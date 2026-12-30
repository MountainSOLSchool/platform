import type { Clip, VideoClip, Voice } from '../model';
import { drawCover } from './draw';
import {
    closeVideo,
    loadImageBlob,
    openVideo,
    readDuration,
    seek,
    waitFor,
} from './elements';
import { UnreadableFileError } from './errors';
import { loadSound } from './sound';
import { loadMedia, saveMedia } from './storage';

/** Enough for the slow zoom into a full size video. */
const PHOTO_WIDTH = 1280;
const PHOTO_HEIGHT = 2280;
const PHOTO_MAX_SIDE = 4096;
/** People move a little when they tap record, so the used part starts after that. */
const SKIPPED_START = 0.3;
const STRIP = { width: 700, height: 128, pictures: 7, gap: 2 };

function newCanvas(
    width: number,
    height: number
): [HTMLCanvasElement, CanvasRenderingContext2D] {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const context = canvas.getContext('2d');
    if (!context) {
        throw new UnreadableFileError();
    }
    return [canvas, context];
}

/**
 * Saves a smaller, upright copy. That also leaves out the place and time phones
 * put into photos.
 */
async function photoFromFile(blob: Blob): Promise<Clip | undefined> {
    const image = await loadImageBlob(blob);
    if (!image) {
        return undefined;
    }
    const { naturalWidth: width, naturalHeight: height } = image;
    const scale = Math.min(
        1,
        Math.max(PHOTO_WIDTH / width, PHOTO_HEIGHT / height),
        PHOTO_MAX_SIDE / Math.max(width, height)
    );
    const [canvas, context] = newCanvas(width * scale, height * scale);
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const copy = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.88)
    );
    canvas.width = 0;
    return copy ? { kind: 'photo', key: await saveMedia(copy) } : undefined;
}

async function videoFromFile(
    blob: Blob,
    seconds: number
): Promise<Clip | undefined> {
    const video = await openVideo(blob);
    if (!video) {
        return undefined;
    }
    try {
        const duration = await readDuration(video);
        if (!duration) {
            return undefined;
        }
        const start = Math.min(SKIPPED_START, Math.max(0, duration - seconds));
        await seek(video, Math.min(start + 0.1, duration / 2));
        const [canvas, context] = newCanvas(270, 480);
        drawCover(context, video, { x: 0, y: 0, width: 270, height: 480 });
        const poster = canvas.toDataURL('image/jpeg', 0.7);
        const key = await saveMedia(blob);
        return { kind: 'video', key, duration, start, poster };
    } finally {
        closeVideo(video);
    }
}

export async function clipFromFile(blob: Blob, seconds: number): Promise<Clip> {
    const readers = [
        () => videoFromFile(blob, seconds),
        () => photoFromFile(blob),
    ];
    // Some phones hand over files without saying what they are.
    const wanted = blob.type.startsWith('image/')
        ? [readers[1]]
        : blob.type.startsWith('video/')
          ? [readers[0]]
          : readers;
    for (const read of wanted) {
        const clip = await read();
        if (clip) {
            return clip;
        }
    }
    throw new UnreadableFileError();
}

export async function voiceFromFile(blob: Blob): Promise<Voice> {
    const sound = await loadSound(blob, 0, 1);
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    audio.src = URL.createObjectURL(blob);
    audio.load();
    await waitFor(audio, ['loadedmetadata', 'error'], 8000);
    const duration = await readDuration(audio);
    closeVideo(audio);
    if (!sound || !duration) {
        throw new UnreadableFileError();
    }
    return { key: await saveMedia(blob), duration };
}

/** Draws a clip as a row of small pictures. */
export async function drawFilmstrip(
    clip: VideoClip,
    canvas: HTMLCanvasElement
): Promise<void> {
    const { width, height, pictures, gap } = STRIP;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    const blob = await loadMedia(clip.key);
    const video = blob && (await openVideo(blob));
    if (!video) {
        return;
    }
    const step = width / pictures;
    for (let i = 0; context && i < pictures && canvas.isConnected; i++) {
        await seek(video, (clip.duration * (i + 0.5)) / pictures);
        drawCover(context, video, {
            x: i * step,
            y: 0,
            width: step - gap,
            height,
        });
    }
    closeVideo(video);
}
