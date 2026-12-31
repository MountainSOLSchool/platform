import { env, InferenceSession, Tensor } from 'onnxruntime-web/wasm';
import { featuresOf } from './features';
import { guess } from './guess';
import { match } from './match';
import type { Answer, Request } from './messages';

/** 256 MB in blocks of 64 KB. It needs about 70 MB. */
const MOST_MEMORY = 4096;

/**
 * The program asks for up to 4 GB. iPhones set aside all that a shared memory
 * may ever need, and some refuse.
 */
const { Memory } = WebAssembly;
WebAssembly.Memory = class extends Memory {
    constructor(wanted: WebAssembly.MemoryDescriptor) {
        const maximum = Math.min(wanted.maximum ?? MOST_MEMORY, MOST_MEMORY);
        super({ ...wanted, maximum });
    }
};

let session: InferenceSession | undefined;

const answer = (message: Answer) => postMessage(message);

const unpack = (file: Blob): Promise<ArrayBuffer> =>
    new Response(
        file.stream().pipeThrough(new DecompressionStream('gzip'))
    ).arrayBuffer();

async function open(model: Blob, runtime: Blob): Promise<void> {
    // More threads would need headers that the rest of the site can't have.
    env.wasm.numThreads = 1;
    let bytes: Uint8Array;
    try {
        env.wasm.wasmBinary = await unpack(runtime);
        bytes = new Uint8Array(await unpack(model));
    } catch {
        answer({ type: 'failed', isDamaged: true });
        return;
    }
    session = await InferenceSession.create(bytes, {
        executionProviders: ['wasm'],
    });
    answer({ type: 'open' });
}

async function listen({
    samples,
    say,
    used,
}: Extract<Request, { type: 'listen' }>): Promise<void> {
    if (!session) throw new Error('Not open yet');
    const guesses = await guess(
        session,
        (values, dims) => new Tensor('float32', values, dims),
        featuresOf(samples),
        (done) => answer({ type: 'progress', done })
    );
    answer({ type: 'heard', spoken: match(say, guesses, used) });
}

addEventListener('message', ({ data }: MessageEvent<Request>) => {
    const work =
        data.type === 'open' ? open(data.model, data.runtime) : listen(data);
    work.catch(() => answer({ type: 'failed', isDamaged: false }));
});
