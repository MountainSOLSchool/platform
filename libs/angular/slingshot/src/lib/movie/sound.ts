import type { InputAudioTrack } from 'mediabunny';
import { MAX_SECONDS } from '../model';
import { effectSamples } from './effect-sounds';
import { type Loudness, measureLoudness, SAMPLE_RATE } from './loudness';
import {
    type LoadedSound,
    type MeasuredPart,
    mixSound,
    type SoundPart,
} from './mixing';
import { loadMedia } from './storage';

/** Decoding a whole file this big could make a phone close the page. */
const MAX_WHOLE_FILE = 60_000_000;
/** A song is a small file, but a long one fills a phone's memory once open. */
const MAX_WHOLE_SONG_SECONDS = 120;
/** How long opened sounds stay, so the next change of volume is quick. */
const KEEP_MS = 20_000;
/** Around the needed part of a song, as its first moments can come out wrong. */
const MARGIN = 0.2;

interface Sound {
    buffer: AudioBuffer;
    /** The moment of the recording at which the buffer begins, in seconds. */
    begins: number;
}

/** Safari's switch between playing out loud and recording. */
interface AudioSessionNavigator {
    audioSession?: { type: 'auto' | 'playback' };
}

let context: AudioContext | undefined;
let wasHidden = false;

if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
        wasHidden ||= document.hidden;
    });
}

/** Must be called right from a tap, or phones stay silent. */
export function wakeSpeaker(): AudioContext {
    setSession('playback');
    // After another app was in front, iPhones often leave the old one silent
    // for good, even when it says it's running. A new one always works.
    if (wasHidden || (context && context.state !== 'running')) {
        void context?.close().catch(() => undefined);
        context = undefined;
        wasHidden = false;
    }
    context ??= new AudioContext();
    void context.resume().catch(() => undefined);
    return context;
}

/** With `playback`, iPhones play even when switched to silent, but cannot record. */
export function setSession(type: 'auto' | 'playback'): void {
    const { audioSession } = navigator as AudioSessionNavigator;
    if (audioSession) {
        audioSession.type = type;
    }
}

async function decode(blob: Blob): Promise<AudioBuffer> {
    const decoder = new OfflineAudioContext(1, 1, SAMPLE_RATE);
    return decoder.decodeAudioData(await blob.arrayBuffer());
}

/** Copies just the needed sound into a small file, without decoding anything. */
async function cutSound(
    blob: Blob,
    from: number,
    seconds: number
): Promise<{ blob: Blob; begins: number } | undefined> {
    const media = await import('mediabunny');
    const input = new media.Input({
        formats: media.ALL_FORMATS,
        source: new media.BlobSource(blob),
    });
    try {
        const track = await input.getPrimaryAudioTrack();
        if (!track) {
            return undefined;
        }
        const codec = await track.getCodec();
        const config = await track.getDecoderConfig();
        if (!codec || !config) {
            throw new Error('Only the browser may know this kind of sound');
        }
        const origin = await input.getFirstTimestamp();
        const packets = new media.EncodedPacketSink(track as InputAudioTrack);
        const first =
            (await packets.getPacket(origin + from)) ??
            (await packets.getFirstPacket());
        const until = origin + from + seconds;
        if (!first || first.timestamp >= until) {
            return undefined;
        }
        const target = new media.BufferTarget();
        const format = codec.startsWith('pcm')
            ? new media.WavOutputFormat()
            : codec === 'opus' || codec === 'vorbis'
              ? new media.WebMOutputFormat()
              : codec === 'mp3'
                ? new media.Mp3OutputFormat({ xingHeader: false })
                : codec === 'flac'
                  ? new media.FlacOutputFormat()
                  : new media.Mp4OutputFormat({ fastStart: 'in-memory' });
        const output = new media.Output({ format, target });
        const source = new media.EncodedAudioPacketSource(codec);
        output.addAudioTrack(source);
        await output.start();
        for await (const packet of packets.packets(first)) {
            if (packet.timestamp >= until) {
                break;
            }
            await source.add(
                packet.clone({
                    timestamp: Math.max(0, packet.timestamp - first.timestamp),
                }),
                { decoderConfig: config }
            );
        }
        await output.finalize();
        return target.buffer
            ? {
                  blob: new Blob([target.buffer]),
                  begins: first.timestamp - origin,
              }
            : undefined;
    } finally {
        input.dispose();
    }
}

/** The sound of a recording from a moment on, or undefined when it is silent. */
export async function loadSound(
    blob: Blob,
    from: number,
    seconds: number,
    maxWholeFile = MAX_WHOLE_FILE
): Promise<Sound | undefined> {
    try {
        const cut = await cutSound(blob, from, seconds);
        return cut && { buffer: await decode(cut.blob), begins: cut.begins };
    } catch {
        if (blob.size > maxWholeFile) {
            return undefined;
        }
        try {
            return { buffer: await decode(blob), begins: 0 };
        } catch {
            return undefined;
        }
    }
}

/** Like `loadSound`, but never opens the whole of a long song. */
export function loadMusic(
    blob: Blob,
    from: number,
    seconds: number,
    duration = Infinity
): Promise<Sound | undefined> {
    const isShort = duration <= MAX_WHOLE_SONG_SECONDS;
    return loadSound(blob, from, seconds, isShort ? MAX_WHOLE_FILE : 0);
}

function toMono({ buffer, begins }: Sound): LoadedSound {
    const count = buffer.numberOfChannels;
    if (count === 1) {
        return { samples: buffer.getChannelData(0), begins };
    }
    const samples = new Float32Array(buffer.length);
    for (let channel = 0; channel < count; channel++) {
        const from = buffer.getChannelData(channel);
        for (let i = 0; i < samples.length; i++) {
            samples[i] += from[i] / count;
        }
    }
    return { samples, begins };
}

/** Of a recording's used part. Recordings never change, so once is enough. */
const measured = new Map<string, Loudness & { seconds: number }>();
const opened = new Map<string, LoadedSound>();
let forgetting: ReturnType<typeof setTimeout> | undefined;

function forgetLater(): void {
    clearTimeout(forgetting);
    forgetting = setTimeout(() => opened.clear(), KEEP_MS);
}

async function openPart(
    { kind, key, duration }: SoundPart,
    from: number,
    seconds: number
): Promise<LoadedSound | undefined> {
    const name = [key, from, seconds].join();
    const before = opened.get(name);
    if (before) {
        return before;
    }
    const blob = await loadMedia(key).catch(() => undefined);
    const sound =
        blob &&
        (kind === 'music'
            ? await loadMusic(blob, from, seconds, duration)
            : await loadSound(blob, from, seconds));
    if (!sound) {
        return undefined;
    }
    const mono = toMono(sound);
    opened.set(name, mono);
    return mono;
}

/** Opens what is needed between 0 and `seconds`, and how loud all of it is. */
async function measurePart(
    part: SoundPart,
    seconds: number
): Promise<MeasuredPart | undefined> {
    const { kind, key, from, at, target } = part;
    const samples = effectSamples(key);
    if (samples) {
        // Made as loud as it should be, and never someone talking.
        const loudness = { lufs: target, floor: -Infinity, active: [] };
        return { part, loudness, sound: { samples, begins: 0 } };
    }
    // The same part of a song for every scene, or its volume would differ.
    const used = kind === 'music' ? MAX_SECONDS : part.seconds;
    const name = [key, from, used].join();
    const known = measured.get(name);
    if (known && (at >= seconds || at + part.seconds <= 0)) {
        return { part, loudness: known };
    }
    const isRepeated = !known || known.seconds < part.seconds - MARGIN;
    if (known && kind === 'music' && !isRepeated && seconds < used / 2) {
        const begin = Math.max(0, -at - MARGIN);
        const sound = await openPart(part, begin, seconds + 2 * MARGIN);
        return (
            sound && {
                part,
                loudness: known,
                sound: { ...sound, isExcerpt: true },
            }
        );
    }
    const sound = await openPart(part, from, used);
    if (!sound) {
        return undefined;
    }
    const first = Math.max(0, Math.round((from - sound.begins) * SAMPLE_RATE));
    const heard = sound.samples.subarray(first, first + used * SAMPLE_RATE);
    const loudness = known ?? {
        ...measureLoudness(heard),
        seconds: heard.length / SAMPLE_RATE,
    };
    measured.set(name, loudness);
    return { part, loudness, sound };
}

export interface SoundTrack {
    buffer: AudioBuffer;
    /** Needed sounds that are gone, cannot be opened or are not there at all. */
    missing: SoundPart[];
}

/** Mixes the whole sound track. Recordings are opened one after the other. */
export async function renderSound(
    parts: SoundPart[],
    seconds: number,
    signal?: AbortSignal
): Promise<SoundTrack> {
    const missing: SoundPart[] = [];
    const found: MeasuredPart[] = [];
    try {
        for (const part of parts) {
            signal?.throwIfAborted();
            const sound = await measurePart(part, seconds);
            if (sound) {
                found.push(sound);
            } else if (part.isNeeded) {
                missing.push(part);
            }
        }
    } finally {
        forgetLater();
    }
    signal?.throwIfAborted();
    const mix = mixSound(found, seconds);
    const buffer = new AudioBuffer({
        length: mix.length,
        sampleRate: SAMPLE_RATE,
    });
    buffer.copyToChannel(mix, 0);
    return { buffer, missing };
}
