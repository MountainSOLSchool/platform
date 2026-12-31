import type { Speech } from '../movie/captions';
import { loadSound } from '../movie/sound';
import { loadMedia } from '../movie/storage';
import { SAMPLE_RATE } from './features';

/** Longer recordings are only heard around the used part. */
const MOST_SECONDS = 180;

export interface SoundToHear {
    samples: Float32Array;
    /** The moment of the recording at which the samples begin, in seconds. */
    begins: number;
}

/** A recording's sound as the model needs it, or undefined when it has none. */
export async function soundToHear(
    { key, duration, start }: Speech,
    seconds: number
): Promise<SoundToHear | undefined> {
    const blob = await loadMedia(key).catch(() => undefined);
    if (!blob) return undefined;
    const isLong = duration > MOST_SECONDS;
    const from = isLong ? Math.max(0, start - 5) : 0;
    const sound = await loadSound(
        blob,
        from,
        isLong ? seconds + 10 : duration + 1
    );
    if (!sound?.buffer.length) return undefined;
    const mixer = new OfflineAudioContext(
        1,
        Math.ceil(sound.buffer.duration * SAMPLE_RATE),
        SAMPLE_RATE
    );
    const source = mixer.createBufferSource();
    source.buffer = sound.buffer;
    source.connect(mixer.destination);
    source.start();
    const heard = await mixer.startRendering();
    return { samples: heard.getChannelData(0), begins: sound.begins };
}
