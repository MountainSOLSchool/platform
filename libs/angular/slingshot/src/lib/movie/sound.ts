import type { InputAudioTrack } from 'mediabunny';
import type { SoundPart } from './mixing';
import { loadMedia } from './storage';

const SAMPLE_RATE = 48000;
const FADE_IN = 0.03;
const FADE_OUT = 0.08;
/** Decoding a whole file this big could make a phone close the page. */
const MAX_WHOLE_FILE = 60_000_000;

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
        const codec = await track?.getCodec();
        const config = await track?.getDecoderConfig();
        if (!track || !codec || !config) {
            return undefined;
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
    seconds: number
): Promise<Sound | undefined> {
    try {
        const cut = await cutSound(blob, from, seconds);
        return cut && { buffer: await decode(cut.blob), begins: cut.begins };
    } catch {
        if (blob.size > MAX_WHOLE_FILE) {
            return undefined;
        }
        try {
            return { buffer: await decode(blob), begins: 0 };
        } catch {
            return undefined;
        }
    }
}

function place(
    mixer: OfflineAudioContext,
    sound: Sound,
    part: SoundPart
): void {
    const lead = part.from - sound.begins;
    const offset = Math.max(0, lead);
    const start = part.at + Math.max(0, -lead);
    const end = Math.min(
        part.at + part.seconds,
        start + sound.buffer.duration - offset
    );
    if (end <= start) {
        return;
    }
    const source = mixer.createBufferSource();
    const volume = mixer.createGain();
    const fadeIn = Math.min(FADE_IN, (end - start) / 2);
    const fadeOut = Math.min(FADE_OUT, (end - start) / 2);
    source.buffer = sound.buffer;
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(part.volume, start + fadeIn);
    volume.gain.setValueAtTime(part.volume, end - fadeOut);
    volume.gain.linearRampToValueAtTime(0, end);
    source.connect(volume).connect(mixer.destination);
    source.start(start, offset, end - start);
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
    const mixer = new OfflineAudioContext(
        1,
        Math.max(1, Math.floor(seconds * SAMPLE_RATE)),
        SAMPLE_RATE
    );
    for (const part of parts) {
        signal?.throwIfAborted();
        const blob = await loadMedia(part.key).catch(() => undefined);
        const sound = blob && (await loadSound(blob, part.from, part.seconds));
        if (sound) {
            place(mixer, sound, part);
        } else if (part.isNeeded) {
            missing.push(part);
        }
    }
    return { buffer: await mixer.startRendering(), missing };
}
