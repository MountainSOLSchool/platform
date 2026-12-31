import { MODEL_FILE, RUNTIME_FILE } from './manifest';

const FOLDER = '/assets/listen/';
/** Not named after a release: the files stay when the app changes. */
const CACHE = 'slingshot-listen';
const FILES = [MODEL_FILE, RUNTIME_FILE];
const TOTAL = FILES.reduce((sum, { bytes }) => sum + bytes, 0);

export const DOWNLOAD_MB = Math.round(TOTAL / 1e6);

export class DownloadError extends Error {
    override name = 'DownloadError';
}

export interface ListeningFiles {
    model: Blob;
    runtime: Blob;
    /** False when the phone had no room, so they'd be downloaded again. */
    isKept: boolean;
}

/** Undefined where nothing can be kept, as in some private windows. */
async function openCache(): Promise<Cache | undefined> {
    try {
        return await caches.open(CACHE);
    } catch {
        return undefined;
    }
}

export async function isDownloaded(): Promise<boolean> {
    const cache = await openCache();
    const found = await Promise.all(
        FILES.map(({ name }) => cache?.match(FOLDER + name))
    );
    return found.every(Boolean);
}

/** For files that turn out to be damaged. */
export async function forgetFiles(): Promise<void> {
    await caches.delete(CACHE).catch(() => false);
}

async function download(
    { name, bytes }: { name: string; bytes: number },
    signal: AbortSignal,
    onBytes: (count: number) => void
): Promise<Blob> {
    const chunks: BlobPart[] = [];
    let size = 0;
    try {
        // Kept in our own cache, so the browser needn't keep it as well.
        const response = await fetch(FOLDER + name, {
            signal,
            cache: 'no-store',
        });
        if (response.ok && response.body) {
            const reader = response.body.getReader();
            for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                chunks.push(value);
                size += value.byteLength;
                onBytes(value.byteLength);
            }
        }
    } catch {
        signal.throwIfAborted();
    }
    // For a file that isn't there, the server sends the app's page.
    if (size !== bytes) throw new DownloadError();
    return new Blob(chunks);
}

async function deleteOld(cache: Cache): Promise<void> {
    const names = new Set(FILES.map(({ name }) => FOLDER + name));
    const saved = await cache.keys();
    await Promise.all(
        saved
            .filter(({ url }) => !names.has(new URL(url).pathname))
            .map((request) => cache.delete(request))
    );
}

/** From this phone when they're here, or else from our own site. */
export async function loadFiles(
    signal: AbortSignal,
    onProgress: (done: number) => void
): Promise<ListeningFiles> {
    const cache = await openCache();
    if (cache) await deleteOld(cache);
    let received = 0;
    let isKept = !!cache;
    const onBytes = (count: number) => {
        received += count;
        onProgress(received / TOTAL);
    };
    const load = async (file: { name: string; bytes: number }) => {
        const url = FOLDER + file.name;
        const saved = await cache?.match(url);
        if (saved) {
            onBytes(file.bytes);
            return saved.blob();
        }
        const blob = await download(file, signal, onBytes);
        try {
            await cache?.put(url, new Response(blob));
        } catch {
            isKept = false;
        }
        return blob;
    };
    const model = await load(MODEL_FILE);
    const runtime = await load(RUNTIME_FILE);
    signal.throwIfAborted();
    return { model, runtime, isKept };
}
