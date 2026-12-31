import { DownloadError, isDownloaded, loadFiles } from './files';
import { MODEL_FILE, RUNTIME_FILE } from './manifest';

const saved = new Map<string, { blob: () => Promise<Blob> }>();
const page = globalThis as unknown as Record<string, unknown>;
const forever = () => new AbortController().signal;
let isFull = false;

/** Answers with this many bytes, in two pieces. */
function answerWith(sizeOf: (url: string) => number): jest.Mock {
    const fetch = jest.fn(async (url: string) => {
        const size = sizeOf(url);
        const pieces = [size - 10, 10].map((byteLength) => ({ byteLength }));
        const read = async () => {
            const value = pieces.shift();
            return { done: !value, value };
        };
        return { ok: true, body: { getReader: () => ({ read }) } };
    });
    page['fetch'] = fetch;
    return fetch;
}

const rightSize = (url: string) =>
    [MODEL_FILE, RUNTIME_FILE].find(({ name }) => url.endsWith(name))?.bytes ??
    0;

beforeEach(() => {
    saved.clear();
    isFull = false;
    const cache = {
        match: async (url: string) => saved.get(url),
        keys: async () =>
            [...saved.keys()].map((path) => ({
                url: `https://sol.org${path}`,
            })),
        delete: async ({ url }: { url: string }) =>
            saved.delete(new URL(url).pathname),
        put: async (url: string, response: never) => {
            if (isFull) throw new Error('QuotaExceededError');
            saved.set(url, response);
        },
    };
    page['caches'] = { open: async () => cache };
    page['Response'] = class {
        constructor(private readonly content: Blob) {}
        blob = async () => this.content;
    };
});

it('downloads once, with progress, and then keeps the files', async () => {
    const fetch = answerWith(rightSize);
    const progress: number[] = [];
    expect(await isDownloaded()).toBe(false);
    const files = await loadFiles(forever(), (done) => progress.push(done));
    expect(files.isKept).toBe(true);
    expect(progress).toEqual([...progress].sort((a, b) => a - b));
    expect(progress.at(-1)).toBe(1);
    expect(await isDownloaded()).toBe(true);
    await loadFiles(forever(), () => undefined);
    expect(fetch).toHaveBeenCalledTimes(2);
});

it('deletes the files of an earlier version', async () => {
    answerWith(rightSize);
    saved.set('/assets/listen/model-old.bin', { blob: async () => new Blob() });
    await loadFiles(forever(), () => undefined);
    expect([...saved.keys()].sort()).toEqual([
        `/assets/listen/${MODEL_FILE.name}`,
        `/assets/listen/${RUNTIME_FILE.name}`,
    ]);
});

it('does not keep half a file, or a page sent instead', async () => {
    answerWith(() => 5000);
    await expect(loadFiles(forever(), () => undefined)).rejects.toThrow(
        DownloadError
    );
    expect(saved.size).toBe(0);
});

it('says when there is no connection', async () => {
    page['fetch'] = async () => {
        throw new TypeError('Failed to fetch');
    };
    await expect(loadFiles(forever(), () => undefined)).rejects.toThrow(
        DownloadError
    );
});

it('still works on a full phone', async () => {
    answerWith(rightSize);
    isFull = true;
    const files = await loadFiles(forever(), () => undefined);
    expect(files.isKept).toBe(false);
});
