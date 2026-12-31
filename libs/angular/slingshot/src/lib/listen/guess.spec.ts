import type { InferenceSession } from 'onnxruntime-web/wasm';
import { BANDS, type Features } from './features';
import { guess } from './guess';

/** Stands in for the model: says for each frame which moment it was given. */
function echo(sizes: number[]): InferenceSession {
    const run = async ({
        sound,
    }: {
        sound: { data: number[]; dims: number[] };
    }) => {
        const size = sound.dims[2];
        sizes.push(size);
        const count = Math.ceil(size / 4);
        const data = Float32Array.from({ length: count * 2 }, (_, i) =>
            i % 2 ? -1 : sound.data[Math.floor(i / 2) * 4]
        );
        return { out: { data, dims: [1, count, 2], dispose: () => undefined } };
    };
    return {
        inputNames: ['sound'],
        outputNames: ['out'],
        run,
    } as unknown as InferenceSession;
}

const makeTensor = (data: Float32Array, dims: number[]) =>
    ({ data, dims, dispose: () => undefined }) as never;

function moments(frames: number): Features {
    const values = new Float32Array(BANDS * frames).map((_, i) => i % frames);
    return { values, frames };
}

it.each([1, 7, 900, 1199, 1200, 1201, 2000, 2100, 6003])(
    'hears %i moments, each once and in order',
    async (frames) => {
        const sizes: number[] = [];
        const progress: number[] = [];
        const result = await guess(
            echo(sizes),
            makeTensor,
            moments(frames),
            (done) => progress.push(done)
        );
        expect(result.frames).toBe(Math.ceil(frames / 4));
        const heard = Array.from(result.values).filter((_, i) => i % 2 === 0);
        expect(heard).toEqual(heard.map((_, i) => i * 4));
        expect(result.step).toBeCloseTo(0.04);
        expect(progress.at(-1)).toBe(1);
        // The model has room for 3000.
        expect(Math.max(...sizes)).toBeLessThanOrEqual(1400);
    }
);
