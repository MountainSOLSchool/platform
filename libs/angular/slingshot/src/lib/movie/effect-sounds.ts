import type { EffectSound } from '../content/effects';
import { SAMPLE_RATE } from './loudness';

/** Made here, so there are no recordings to load or to give credit for. */
const PREFIX = 'effect:';

interface Tone {
    /** In hertz, sliding from one to the other. */
    from: number;
    to: number;
    seconds: number;
    volume: number;
    at?: number;
    shape?: 'sine' | 'triangle' | 'saw';
}

interface Hiss {
    /** Where most of it is, in hertz. */
    from: number;
    to: number;
    seconds: number;
    volume: number;
    at?: number;
    /** Seconds until it is loudest. */
    rise?: number;
}

const SHAPES = {
    sine: (turn: number) => Math.sin(turn * Math.PI * 2),
    triangle: (turn: number) => 1 - 4 * Math.abs((turn % 1) - 0.5),
    saw: (turn: number) => 2 * (turn % 1) - 1,
};

const SOUNDS: Record<EffectSound, { tones?: Tone[]; hisses?: Hiss[] }> = {
    pop: { tones: [{ from: 420, to: 900, seconds: 0.1, volume: 0.45 }] },
    boing: {
        tones: [
            { from: 180, to: 520, seconds: 0.13, volume: 0.4 },
            { from: 520, to: 210, seconds: 0.36, volume: 0.35, at: 0.11 },
        ],
    },
    thud: {
        tones: [{ from: 150, to: 40, seconds: 0.4, volume: 0.8 }],
        hisses: [{ from: 300, to: 90, seconds: 0.18, volume: 0.6 }],
    },
    dun: {
        tones: [
            { from: 98, to: 92, seconds: 0.5, volume: 0.22, shape: 'saw' },
            { from: 147, to: 138, seconds: 0.5, volume: 0.18, shape: 'saw' },
            { from: 196, to: 184, seconds: 0.5, volume: 0.12, shape: 'saw' },
            { from: 60, to: 48, seconds: 0.5, volume: 0.4 },
        ],
    },
    scratch: {
        hisses: [
            { from: 900, to: 3800, seconds: 0.16, volume: 0.9, rise: 0.05 },
            { from: 3200, to: 350, seconds: 0.26, volume: 0.9, at: 0.15 },
        ],
    },
    creep: {
        tones: [196, 220, 196, 175, 165, 175].map((note, k) => ({
            from: note,
            to: note * 0.99,
            seconds: 0.22,
            volume: 0.35,
            at: k * 0.27,
            shape: 'triangle' as const,
        })),
    },
    ding: {
        tones: [
            { from: 1046, to: 1040, seconds: 0.8, volume: 0.3 },
            { from: 1568, to: 1560, seconds: 0.7, volume: 0.15 },
        ],
    },
    whoosh: {
        hisses: [
            { from: 400, to: 3200, seconds: 0.5, volume: 0.9, rise: 0.22 },
        ],
    },
    rip: {
        hisses: [
            { from: 1500, to: 5200, seconds: 0.6, volume: 0.8, rise: 0.05 },
        ],
    },
    tick: { hisses: [{ from: 2200, to: 700, seconds: 0.07, volume: 0.9 }] },
    down: { tones: [{ from: 900, to: 220, seconds: 0.5, volume: 0.35 }] },
    up: { tones: [{ from: 220, to: 900, seconds: 0.45, volume: 0.35 }] },
};

export function effectSoundKey(sound: EffectSound): string {
    return PREFIX + sound;
}

export function effectSoundSeconds(sound: EffectSound): number {
    const { tones = [], hisses = [] } = SOUNDS[sound];
    return Math.max(
        ...[...tones, ...hisses].map(({ at = 0, seconds }) => at + seconds)
    );
}

const loudnessAt = (t: number, seconds: number, rise: number) =>
    t < rise ? t / rise : ((seconds - t) / (seconds - rise)) ** 2;

function addTone(samples: Float32Array, tone: Tone): void {
    const { from, to, seconds, volume, at = 0, shape = 'sine' } = tone;
    const first = Math.round(at * SAMPLE_RATE);
    const count = Math.floor(seconds * SAMPLE_RATE);
    let turn = 0;
    for (let i = 0; i < count && first + i < samples.length; i++) {
        turn += (from * (to / from) ** (i / count)) / SAMPLE_RATE;
        samples[first + i] +=
            SHAPES[shape](turn) *
            volume *
            loudnessAt(i / SAMPLE_RATE, seconds, 0.006);
    }
}

function addHiss(samples: Float32Array, hiss: Hiss): void {
    const { from, to, seconds, volume, at = 0, rise = 0.006 } = hiss;
    const first = Math.round(at * SAMPLE_RATE);
    const count = Math.floor(seconds * SAMPLE_RATE);
    let [low, band, seed] = [0, 0, 1];
    for (let i = 0; i < count && first + i < samples.length; i++) {
        // The same noise every time, so making a video twice gives the same one.
        seed = (seed * 16807) % 2147483647;
        const noise = (seed / 2147483647) * 2 - 1;
        const pitch = from * (to / from) ** (i / count);
        const step = 2 * Math.sin((Math.PI * pitch) / SAMPLE_RATE);
        low += step * band;
        band += step * (noise - low - 0.9 * band);
        samples[first + i] +=
            band * volume * loudnessAt(i / SAMPLE_RATE, seconds, rise);
    }
}

/** Undefined for the key of a recording. */
export function effectSamples(key: string): Float32Array | undefined {
    const name = key.startsWith(PREFIX) && key.slice(PREFIX.length);
    if (!name || !(name in SOUNDS)) {
        return undefined;
    }
    const sound = name as EffectSound;
    const samples = new Float32Array(
        Math.ceil(effectSoundSeconds(sound) * SAMPLE_RATE)
    );
    const { tones = [], hisses = [] } = SOUNDS[sound];
    tones.forEach((tone) => addTone(samples, tone));
    hisses.forEach((hiss) => addHiss(samples, hiss));
    return samples;
}
