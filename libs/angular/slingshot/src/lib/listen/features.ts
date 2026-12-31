/** What the model hears: loudness in 80 bands of pitch, 100 times a second. */
export const SAMPLE_RATE = 16000;
export const BANDS = 80;
export const HOP = 160;
const FFT = 512;
const WINDOW = 400;
const BINS = FFT / 2 + 1;
const PREEMPHASIS = 0.97;

const toMel = (hertz: number) =>
    hertz < 1000
        ? (hertz * 3) / 200
        : 15 + (Math.log(hertz / 1000) * 27) / Math.log(6.4);
const toHertz = (mel: number) =>
    mel < 15
        ? (mel * 200) / 3
        : 1000 * Math.exp(((mel - 15) * Math.log(6.4)) / 27);

interface Band {
    first: number;
    weights: Float32Array;
}

/** The overlapping triangles the model was trained with. */
export function melBands(): Band[] {
    const top = toMel(SAMPLE_RATE / 2);
    const edges = Array.from({ length: BANDS + 2 }, (_, i) =>
        toHertz((top * i) / (BANDS + 1))
    );
    return Array.from({ length: BANDS }, (_, band) => {
        const [low, middle, high] = edges.slice(band, band + 3);
        const all = Array.from({ length: BINS }, (_, bin) => {
            const hertz = (bin * SAMPLE_RATE) / FFT;
            const up = (hertz - low) / (middle - low);
            const down = (high - hertz) / (high - middle);
            return (Math.max(0, Math.min(up, down)) * 2) / (high - low);
        });
        const first = Math.max(
            0,
            all.findIndex((weight) => weight > 0)
        );
        const count = all.filter((weight) => weight > 0).length;
        return {
            first,
            weights: Float32Array.from(all.slice(first, first + count)),
        };
    });
}

function makeFft(): (re: Float64Array, im: Float64Array) => void {
    const cos = Float64Array.from({ length: FFT / 2 }, (_, i) =>
        Math.cos((2 * Math.PI * i) / FFT)
    );
    const sin = Float64Array.from({ length: FFT / 2 }, (_, i) =>
        Math.sin((2 * Math.PI * i) / FFT)
    );
    const bits = Math.log2(FFT);
    const swaps = Uint16Array.from({ length: FFT }, (_, i) => {
        let turned = 0;
        for (let bit = 0; bit < bits; bit++) {
            if (i & (1 << bit)) turned |= 1 << (bits - 1 - bit);
        }
        return turned;
    });
    return (re, im) => {
        for (let i = 0; i < FFT; i++) {
            const j = swaps[i];
            if (j > i) {
                [re[i], re[j]] = [re[j], re[i]];
                [im[i], im[j]] = [im[j], im[i]];
            }
        }
        for (let size = 2; size <= FFT; size *= 2) {
            const half = size / 2;
            const step = FFT / size;
            for (let start = 0; start < FFT; start += size) {
                for (let k = 0; k < half; k++) {
                    const a = start + k;
                    const b = a + half;
                    const [c, s] = [cos[k * step], sin[k * step]];
                    const x = re[b] * c + im[b] * s;
                    const y = im[b] * c - re[b] * s;
                    re[b] = re[a] - x;
                    im[b] = im[a] - y;
                    re[a] += x;
                    im[a] += y;
                }
            }
        }
    };
}

export interface Features {
    /** Band after band, each with `frames` values. */
    values: Float32Array;
    frames: number;
}

export function featuresOf(samples: Float32Array): Features {
    const frames = Math.floor(samples.length / HOP) + 1;
    const values = new Float32Array(BANDS * frames);
    const bands = melBands();
    const fft = makeFft();
    const hann = Float64Array.from(
        { length: WINDOW },
        (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (WINDOW - 1))
    );
    const last = samples.length - 1;
    const at = (i: number) => {
        const k = i < 0 ? -i : i > last ? 2 * last - i : i;
        if (k < 0 || k > last) return 0;
        return k ? samples[k] - PREEMPHASIS * samples[k - 1] : samples[0];
    };
    const re = new Float64Array(FFT);
    const im = new Float64Array(FFT);
    const power = new Float64Array(BINS);
    for (let t = 0; t < frames; t++) {
        re.fill(0);
        im.fill(0);
        const start = t * HOP - WINDOW / 2;
        for (let i = 0; i < WINDOW; i++) {
            re[i + (FFT - WINDOW) / 2] = at(start + i) * hann[i];
        }
        fft(re, im);
        for (let bin = 0; bin < BINS; bin++) {
            power[bin] = re[bin] ** 2 + im[bin] ** 2;
        }
        bands.forEach(({ first, weights }, band) => {
            let sum = 2 ** -24;
            for (let i = 0; i < weights.length; i++) {
                sum += weights[i] * power[first + i];
            }
            values[band * frames + t] = Math.log(sum);
        });
    }
    evenOut(values, frames);
    return { values, frames };
}

/** Each band around zero, so a quiet recording looks like a loud one. */
function evenOut(values: Float32Array, frames: number): void {
    for (let band = 0; band < BANDS; band++) {
        const row = values.subarray(band * frames, (band + 1) * frames);
        const mean = row.reduce((sum, value) => sum + value, 0) / frames;
        const spread = row.reduce((sum, value) => sum + (value - mean) ** 2, 0);
        const scale = Math.sqrt(spread / Math.max(1, frames - 1)) + 1e-5;
        row.forEach((value, t) => (row[t] = (value - mean) / scale));
    }
}
