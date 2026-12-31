import type { InferenceSession, TypedTensor } from 'onnxruntime-web/wasm';
import type { Guesses } from './align';
import { BANDS, type Features, HOP, SAMPLE_RATE } from './features';

/** The model joins this many moments into one frame. */
const JOINED = 4;
/** Long recordings are heard in parts, to need less memory. */
const PART = 1000;
/** Heard before and after each part, and left out of the result. */
const EXTRA = 200;

type MakeTensor = (
    values: Float32Array,
    dims: number[]
) => TypedTensor<'float32'>;

/** Lets the model hear a recording. */
export async function guess(
    session: InferenceSession,
    makeTensor: MakeTensor,
    { values, frames }: Features,
    onProgress: (done: number) => void
): Promise<Guesses> {
    const count = Math.ceil(frames / JOINED);
    let result: Float32Array | undefined;
    let pieces = 0;
    for (let start = 0; start < frames; start += PART) {
        const from = Math.max(0, start - EXTRA);
        // A last part that is nearly nothing goes with the one before it.
        const isLast = start + PART + EXTRA >= frames;
        const to = isLast ? frames : start + PART + EXTRA;
        const size = to - from;
        const part = new Float32Array(BANDS * size);
        for (let band = 0; band < BANDS; band++) {
            part.set(
                values.subarray(band * frames + from, band * frames + to),
                band * size
            );
        }
        const input = makeTensor(part, [1, BANDS, size]);
        const output = (await session.run({ [session.inputNames[0]]: input }))[
            session.outputNames[0]
        ];
        const [, , width] = output.dims;
        pieces = width;
        result ??= new Float32Array(count * width);
        const skipped = (start - from) / JOINED;
        const kept = isLast ? Infinity : PART / JOINED;
        const rows = (output.data as Float32Array).subarray(
            skipped * width,
            Math.min(output.dims[1], skipped + kept) * width
        );
        result.set(
            rows.subarray(0, result.length - (start / JOINED) * width),
            (start / JOINED) * width
        );
        input.dispose();
        output.dispose();
        onProgress(to / frames);
        if (isLast) break;
    }
    return {
        values: result ?? new Float32Array(),
        frames: count,
        pieces,
        step: (HOP * JOINED) / SAMPLE_RATE,
    };
}
