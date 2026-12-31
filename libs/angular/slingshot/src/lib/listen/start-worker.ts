import { isDevMode } from '@angular/core';

/**
 * Only holds the address. The build swaps in the finished file's name for
 * anything written like `new Worker(new URL(...))`.
 */
class Worker {
    constructor(
        readonly url: URL,
        readonly options: WorkerOptions
    ) {}
}

/**
 * Browsers fetch a worker's script past our service worker, as its address is
 * outside of /slingshot. So the page fetches it, or it wouldn't work offline.
 */
export async function startWorker(): Promise<globalThis.Worker> {
    const { url, options } = new Worker(
        new URL('./listen.worker', import.meta.url),
        { type: 'module' }
    );
    // With `nx serve` the script needs its address to find its other files.
    if (isDevMode()) return new globalThis.Worker(url, options);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${response.status} for ${url}`);
    const script = new Blob([await response.text()], {
        type: 'text/javascript',
    });
    const address = URL.createObjectURL(script);
    const worker = new globalThis.Worker(address, options);
    const release = () => URL.revokeObjectURL(address);
    // Safari still needs the address while the script is starting.
    worker.addEventListener('message', release, { once: true });
    worker.addEventListener('error', release, { once: true });
    return worker;
}
