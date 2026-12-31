export const SAMPLE_RATE = 48000;

/** Loudness is in LUFS, as in ITU-R BS.1770, where 0 is as loud as it gets. */
export interface Loudness {
    /** Without the pauses. -Infinity when there is nothing to hear. */
    lufs: number;
    /** What is left in the pauses: hiss, wind, a room. */
    floor: number;
    /** When someone talks, or something else is heard, in seconds. */
    active: [number, number][];
}

const BLOCK_SECONDS = 0.1;
const BLOCKS_PER_GATE = 4;
const SILENCE = -70;
const RELATIVE_GATE = -10;
/** The dips inside words end sooner than this. */
const MIN_PAUSE = 0.4;
const MIN_ACTIVE = 0.2;

const toLufs = (power: number) => -0.691 + 10 * Math.log10(power);

/** The mean power of every 100 ms, weighted by how well people hear it. */
function weightedPower(samples: Float32Array): Float64Array {
    const size = SAMPLE_RATE * BLOCK_SECONDS;
    const blocks = new Float64Array(Math.floor(samples.length / size));
    let [a1, a2, b1, b2] = [0, 0, 0, 0];
    for (let block = 0, i = 0; block < blocks.length; block++) {
        let sum = 0;
        for (const end = i + size; i < end; i++) {
            // The two filters of BS.1770 for 48 kHz: a lift of the highs, as a
            // head gives, then less of the lows.
            const a =
                samples[i] + 1.69065929318241 * a1 - 0.73248077421585 * a2;
            const lifted =
                1.53512485958697 * a -
                2.69169618940638 * a1 +
                1.19839281085285 * a2;
            a2 = a1;
            a1 = a;
            const b = lifted + 1.99004745483398 * b1 - 0.99007225036621 * b2;
            const y = b - 2 * b1 + b2;
            b2 = b1;
            b1 = b;
            sum += y * y;
        }
        blocks[block] = sum / size;
    }
    return blocks;
}

function gatedLoudness(blocks: Float64Array): number {
    const gates: number[] = [];
    let sum = 0;
    blocks.forEach((power, i) => {
        sum += power - (blocks[i - BLOCKS_PER_GATE] ?? 0);
        if (i >= BLOCKS_PER_GATE - 1) gates.push(sum / BLOCKS_PER_GATE);
    });
    // Shorter than one gate.
    if (!gates.length && blocks.length) gates.push(sum / blocks.length);
    const loudnessAbove = (least: number) => {
        const heard = gates.filter((power) => toLufs(power) > least);
        return heard.length
            ? toLufs(heard.reduce((a, b) => a + b) / heard.length)
            : -Infinity;
    };
    return loudnessAbove(
        Math.max(SILENCE, loudnessAbove(SILENCE) + RELATIVE_GATE)
    );
}

function activeTimes(
    levels: number[],
    lufs: number,
    floor: number
): [number, number][] {
    // Well above the background, but never so high that quiet words are missed.
    const least = Math.min(lufs - 6, Math.max(lufs - 15, floor + 6));
    const spans: [number, number][] = [];
    levels.forEach((level, i) => {
        if (level < least) return;
        const start = i * BLOCK_SECONDS;
        const last = spans.at(-1);
        if (last && start - last[1] < MIN_PAUSE) {
            last[1] = start + BLOCK_SECONDS;
        } else {
            spans.push([start, start + BLOCK_SECONDS]);
        }
    });
    return spans.filter(([start, end]) => end - start > MIN_ACTIVE - 0.01);
}

export function measureLoudness(samples: Float32Array): Loudness {
    const blocks = weightedPower(samples);
    const lufs = gatedLoudness(blocks);
    const levels = Array.from(blocks, toLufs);
    const inOrder = [...levels].sort((a, b) => a - b);
    const floor = Math.max(-90, inOrder[Math.floor(levels.length / 20)] ?? -90);
    return {
        lufs,
        floor,
        active: lufs === -Infinity ? [] : activeTimes(levels, lufs, floor),
    };
}

const PEAK_BLOCK = 48;
const ATTACK_BLOCKS = 5;
const RELEASE_PER_BLOCK = 0.012;
const TAPS = 12;
/** Between two samples the curve is hardly ever higher than this allows. */
const NEAR = 0.6;

/** For the values a quarter, half and three quarters past a sample. */
const BETWEEN = [0.25, 0.5, 0.75].map((offset) =>
    Float64Array.from({ length: TAPS }, (_, k) => {
        const x = Math.PI * (k - TAPS / 2 + 1 - offset);
        return (Math.sin(x) / x) * (0.5 + 0.5 * Math.cos(x / (TAPS / 2)));
    })
);

/** The highest point of the curve through the samples around `i`. */
function truePeak(samples: Float32Array, i: number): number {
    let peak = Math.abs(samples[i]);
    for (const taps of BETWEEN) {
        let sum = 0;
        for (let k = 0; k < TAPS; k++) {
            sum += taps[k] * (samples[i + k - TAPS / 2 + 1] ?? 0);
        }
        peak = Math.max(peak, Math.abs(sum));
    }
    return peak;
}

/** Turns down just before anything too loud, and back up slowly after it. */
export function limitPeaks(samples: Float32Array, ceiling: number): void {
    const count = Math.ceil(samples.length / PEAK_BLOCK);
    const gains = new Float32Array(count + 1).fill(1);
    let isTooLoud = false;
    for (let block = 0; block < count; block++) {
        const end = Math.min(samples.length, (block + 1) * PEAK_BLOCK);
        let peak = 0;
        for (let i = block * PEAK_BLOCK; i < end; i++) {
            if (Math.abs(samples[i]) > ceiling * NEAR) {
                peak = Math.max(peak, truePeak(samples, i));
            }
        }
        if (peak > ceiling) {
            gains[block] = ceiling / peak;
            isTooLoud = true;
        }
    }
    if (!isTooLoud) return;
    let step = 0;
    for (let block = count - 1; block >= 0; block--) {
        const reached = gains[block + 1] + step;
        if (gains[block] < reached) step = (1 - gains[block]) / ATTACK_BLOCKS;
        else gains[block] = reached;
    }
    for (let block = 1; block <= count; block++) {
        const before = gains[block - 1];
        gains[block] = Math.min(
            gains[block],
            before + (1 - before) * RELEASE_PER_BLOCK
        );
    }
    for (let block = 0; block < count; block++) {
        const begin = block * PEAK_BLOCK;
        const from = Math.min(gains[block], gains[block - 1] ?? 1);
        const to = Math.min(gains[block], gains[block + 1]);
        const end = Math.min(samples.length, begin + PEAK_BLOCK);
        for (let i = begin; i < end; i++) {
            samples[i] *= from + ((to - from) * (i - begin)) / PEAK_BLOCK;
        }
    }
}
