/** Waits for the first of these events, but never for longer than `ms`. */
export function waitFor(
    target: EventTarget,
    events: string[],
    ms: number
): Promise<string | undefined> {
    return new Promise((resolve) => {
        const finish = (event?: Event) => {
            clearTimeout(timer);
            events.forEach((name) => target.removeEventListener(name, finish));
            resolve(event?.type);
        };
        const timer = setTimeout(finish, ms);
        events.forEach((name) => target.addEventListener(name, finish));
    });
}

/** A silent video ready to be drawn, or undefined when it cannot be shown. */
export async function openVideo(
    blob: Blob
): Promise<HTMLVideoElement | undefined> {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.src = URL.createObjectURL(blob);
    video.load();
    await waitFor(video, ['loadeddata', 'error'], 8000);
    if (video.error || !video.videoWidth) {
        closeVideo(video);
        return undefined;
    }
    return video;
}

/** Frees the file and the decoder. Phones allow only a few at a time. */
export function closeVideo(video: HTMLMediaElement): void {
    const url = video.src;
    video.pause();
    video.removeAttribute('src');
    video.load();
    URL.revokeObjectURL(url);
}

export async function seek(
    video: HTMLMediaElement,
    seconds: number
): Promise<void> {
    if (Math.abs(video.currentTime - seconds) < 0.001 && !video.seeking) {
        return;
    }
    const arrived = waitFor(video, ['seeked', 'error'], 1500);
    video.currentTime = seconds;
    await arrived;
}

/** Recordings often leave their length out until the end was visited. */
export async function readDuration(media: HTMLMediaElement): Promise<number> {
    if (media.duration === Infinity) {
        const known = new Promise<void>((resolve) => {
            const check = () => {
                if (Number.isFinite(media.duration)) {
                    media.removeEventListener('durationchange', check);
                    resolve();
                }
            };
            media.addEventListener('durationchange', check);
            setTimeout(resolve, 5000);
        });
        media.currentTime = 1e7;
        await known;
        await seek(media, 0);
    }
    return Number.isFinite(media.duration) ? media.duration : 0;
}

/** The browser turns the picture upright by itself, also when drawn. */
export async function loadImage(
    src: string
): Promise<HTMLImageElement | undefined> {
    const image = new Image();
    const loaded = waitFor(image, ['load', 'error'], 20000);
    image.src = src;
    return (await loaded) === 'load' && image.naturalWidth ? image : undefined;
}

export async function loadImageBlob(
    blob: Blob
): Promise<HTMLImageElement | undefined> {
    const url = URL.createObjectURL(blob);
    try {
        return await loadImage(url);
    } finally {
        URL.revokeObjectURL(url);
    }
}
