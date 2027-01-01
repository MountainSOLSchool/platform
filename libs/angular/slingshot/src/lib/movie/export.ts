import type { CanvasSink, Input } from 'mediabunny';
import type { Project, Scene, VideoClip } from '../model';
import { drawFrame, loadDrawingParts, type Picture } from './draw';
import {
    closeVideo,
    loadImage,
    loadImageBlob,
    openVideo,
    seek,
    waitFor,
} from './elements';
import { CannotMakeVideoError } from './errors';
import { LastPicture } from './last-picture';
import {
    AUDIO_BITRATE,
    checkLength,
    checkSize,
    frameCount,
    FRAMES_PER_SECOND,
    HEIGHT,
    soundSeconds,
    VIDEO_BITRATE,
    WIDTH,
} from './limits';
import { planSound, type SoundPart } from './mixing';
import { renderSound } from './sound';
import { loadMedia } from './storage';
import { sceneAt } from './time';

const MAX_ATTEMPTS = 3;
const TOO_OLD =
    'This browser is too old to finish the video. Your work is saved. Update your phone and try again.';

type Mediabunny = typeof import('mediabunny');

/** The pictures of one scene, in order. */
interface Pictures {
    next(): Promise<Picture | undefined>;
    close(): Promise<void>;
}

export function canMakeVideo(): boolean {
    return (
        typeof VideoEncoder !== 'undefined' &&
        typeof VideoDecoder !== 'undefined' &&
        typeof OfflineAudioContext !== 'undefined'
    );
}

/**
 * Pauses while the page is hidden. Phones take the encoder away then, so a
 * failure after that starts over.
 */
export async function makeVideo(
    project: Project,
    onProgress: (done: number) => void,
    signal?: AbortSignal
): Promise<Blob> {
    if (!canMakeVideo()) {
        throw new CannotMakeVideoError(TOO_OLD);
    }
    checkLength(project);
    const page = watchPage();
    try {
        for (let attempt = 1; ; attempt++) {
            page.wasHidden = document.hidden;
            try {
                return await encode(project, onProgress, signal);
            } catch (error) {
                signal?.throwIfAborted();
                if (error instanceof CannotMakeVideoError) {
                    throw error;
                }
                if (!page.wasHidden || attempt === MAX_ATTEMPTS) {
                    console.error('Making the video failed', error);
                    throw new CannotMakeVideoError(
                        'Something went wrong while putting your video together. Your work is saved. Close other apps and try again.'
                    );
                }
            }
        }
    } finally {
        page.stop();
    }
}

/** Notices the page being hidden and keeps the screen on until then. */
function watchPage() {
    let lock: WakeLockSentinel | undefined;
    let isOver = false;
    const keepOn = async () => {
        try {
            lock = await navigator.wakeLock.request('screen');
            if (isOver) {
                await lock.release();
            }
        } catch {
            // Without it the screen may turn off, and the work pauses.
        }
    };
    const update = () => {
        if (document.hidden) {
            page.wasHidden = true;
        } else {
            void keepOn();
        }
    };
    const page = {
        wasHidden: false,
        stop: () => {
            isOver = true;
            document.removeEventListener('visibilitychange', update);
            void lock?.release().catch(() => undefined);
        },
    };
    document.addEventListener('visibilitychange', update);
    update();
    return page;
}

async function untilVisible(signal?: AbortSignal): Promise<void> {
    while (document.hidden) {
        signal?.throwIfAborted();
        await waitFor(document, ['visibilitychange'], 1000);
    }
}

async function chooseAudioCodec(media: Mediabunny): Promise<'aac' | 'opus'> {
    // iPhones before iOS 26 cannot encode sound, so bring an encoder along.
    if (!(await media.canEncodeAudio('aac'))) {
        const { registerAacEncoder } = await import('@mediabunny/aac-encoder');
        registerAacEncoder();
    }
    for (const codec of ['aac', 'opus'] as const) {
        if (await media.canEncodeAudio(codec)) {
            return codec;
        }
    }
    throw new CannotMakeVideoError(TOO_OLD);
}

/** Finds a missing clip before the long work, not in the middle of it. */
async function checkClips(project: Project): Promise<void> {
    for (const scene of project.scenes) {
        const { clip } = scene;
        const isThere =
            !clip ||
            (clip.kind === 'photo'
                ? await loadPhoto(scene)
                : await loadMedia(clip.key).catch(() => undefined));
        if (!isThere) {
            throw missingClip(scene);
        }
    }
}

function missingClip(scene: Scene): CannotMakeVideoError {
    return new CannotMakeVideoError(
        `The clip for “${scene.name}” could not be opened. Pick it again, then make your video.`
    );
}

function missingSound({ kind, sceneName }: SoundPart): CannotMakeVideoError {
    return new CannotMakeVideoError(
        kind === 'music'
            ? 'Your music could not be opened. Choose it again in “Music and sound”, then make your video.'
            : `The sound for “${sceneName}” is missing. Record your voice for it, then make your video.`
    );
}

async function loadPhoto({ clip }: Scene): Promise<Picture | undefined> {
    if (clip?.kind !== 'photo') {
        return undefined;
    }
    if (clip.src) {
        return loadImage(clip.src);
    }
    const blob = clip.key ? await loadMedia(clip.key) : undefined;
    return blob && loadImageBlob(blob);
}

async function encode(
    project: Project,
    onProgress: (done: number) => void,
    signal?: AbortSignal
): Promise<Blob> {
    onProgress(0);
    await untilVisible(signal);
    const media = await import('mediabunny');
    const quality = new media.Quality({
        bitrate: VIDEO_BITRATE,
        bitrateMode: 'variable',
    });
    const canEncode = await media.canEncodeVideo('avc', {
        width: WIDTH,
        height: HEIGHT,
        frameRate: FRAMES_PER_SECOND,
        quality,
    });
    if (!canEncode) {
        throw new CannotMakeVideoError(TOO_OLD);
    }
    const audioCodec = await chooseAudioCodec(media);
    const cardImage = await loadDrawingParts(project);
    await checkClips(project);
    signal?.throwIfAborted();
    const { buffer: sound, missing } = await renderSound(
        planSound(project),
        soundSeconds(project),
        signal
    );
    if (missing.length) {
        throw missingSound(missing[0]);
    }

    const canvas = document.createElement('canvas');
    canvas.width = WIDTH;
    canvas.height = HEIGHT;
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
        throw new CannotMakeVideoError(TOO_OLD);
    }
    const target = new media.BufferTarget();
    const output = new media.Output({
        format: new media.Mp4OutputFormat({ fastStart: 'in-memory' }),
        target,
    });
    const videoSource = new media.CanvasSource(canvas, {
        codec: 'avc',
        quality,
        keyFrameInterval: 5,
    });
    const audioSource = new media.AudioBufferSource({
        codec: audioCodec,
        quality: new media.Quality({ bitrate: AUDIO_BITRATE }),
    });
    output.addVideoTrack(videoSource, { frameRate: FRAMES_PER_SECOND });
    output.addAudioTrack(audioSource);

    let pictures: Pictures | undefined;
    const last = new LastPicture(WIDTH, HEIGHT);
    try {
        await output.start();
        const addingSound = audioSource
            .add(sound)
            .then(() => audioSource.close());
        addingSound.catch(() => undefined);

        const count = frameCount(project);
        let current: number | undefined;
        for (let frame = 0; frame < count; frame++) {
            signal?.throwIfAborted();
            await untilVisible(signal);
            const t = frame / FRAMES_PER_SECOND;
            const { index } = sceneAt(project, t);
            if (index !== current) {
                current = index;
                await pictures?.close();
                pictures = undefined;
                pictures = await openPictures(media, project.scenes[index]);
            }
            const picture = await pictures?.next();
            drawFrame(
                context,
                project,
                t,
                picture,
                cardImage,
                last.before(index)
            );
            last.notice(project, t, picture, 1.5 / FRAMES_PER_SECOND);
            await videoSource.add(t, 1 / FRAMES_PER_SECOND);
            if (frame % 15 === 0) {
                onProgress(frame / count);
                await new Promise((resolve) => setTimeout(resolve));
            }
        }
        videoSource.close();
        await addingSound;
        await output.finalize();
    } catch (error) {
        await output.cancel().catch(() => undefined);
        throw error;
    } finally {
        await pictures?.close().catch(() => undefined);
        // iPhones free a canvas only once it is empty.
        canvas.width = canvas.height = 0;
        last.close();
    }
    if (!target.buffer) {
        throw new Error('The video is empty');
    }
    checkSize(target.buffer.byteLength);
    onProgress(1);
    return new Blob([target.buffer], { type: 'video/mp4' });
}

async function openPictures(
    media: Mediabunny,
    scene: Scene | undefined
): Promise<Pictures | undefined> {
    if (!scene?.clip) {
        return undefined;
    }
    if (scene.clip.kind === 'photo') {
        const photo = await loadPhoto(scene);
        if (!photo) {
            throw missingClip(scene);
        }
        return { next: async () => photo, close: async () => undefined };
    }
    const blob = await loadMedia(scene.clip.key);
    const pictures =
        blob &&
        ((await decodePictures(media, blob, scene.clip, scene.seconds)) ??
            (await seekPictures(blob, scene.clip)));
    if (!pictures) {
        throw missingClip(scene);
    }
    return pictures;
}

async function decodePictures(
    media: Mediabunny,
    blob: Blob,
    clip: VideoClip,
    seconds: number
): Promise<Pictures | undefined> {
    const input = new media.Input({
        formats: media.ALL_FORMATS,
        source: new media.BlobSource(blob),
    });
    const sink = await openSink(media, input).catch(() => undefined);
    if (!sink) {
        input.dispose();
        return undefined;
    }
    // Sound and picture may begin at different times, so both count from the first.
    const begin = (await input.getFirstTimestamp()) + clip.start;
    const count = Math.ceil(seconds * FRAMES_PER_SECOND) + 1;
    const times = Array.from(
        { length: count },
        (_, i) => begin + i / FRAMES_PER_SECOND
    );
    const frames = sink.canvasesAtTimestamps(times);
    let last: Picture | undefined;
    return {
        next: async () => {
            const { value } = await frames.next();
            last = (value?.canvas as HTMLCanvasElement | undefined) ?? last;
            return last;
        },
        close: async () => {
            await frames.return();
            input.dispose();
        },
    };
}

async function openSink(
    media: Mediabunny,
    input: Input
): Promise<CanvasSink | undefined> {
    const track = await input.getPrimaryVideoTrack();
    return track && (await track.canDecode())
        ? new media.CanvasSink(track, {
              width: WIDTH,
              height: HEIGHT,
              fit: 'cover',
              poolSize: 2,
          })
        : undefined;
}

/** For files only the browser's own player understands. Slower, but it works. */
async function seekPictures(
    blob: Blob,
    clip: VideoClip
): Promise<Pictures | undefined> {
    const video = await openVideo(blob);
    let frame = 0;
    return (
        video && {
            next: async () => {
                const t = clip.start + frame++ / FRAMES_PER_SECOND;
                await seek(video, Math.min(t, clip.duration - 0.05));
                return video;
            },
            close: async () => closeVideo(video),
        }
    );
}
