import { DestroyRef, DOCUMENT, inject, isDevMode } from '@angular/core';
import { FILES_TO_SAVE } from './files-to-save';

const WORKER = '/slingshot/sw.js';
const SCOPE = '/slingshot';
const TAGS: ReadonlyArray<[tag: 'link' | 'meta', attributes: object]> = [
    ['link', { rel: 'manifest', href: '/slingshot/manifest.webmanifest' }],
    ['link', { rel: 'apple-touch-icon', href: '/slingshot/icon-180.png' }],
    ['meta', { name: 'theme-color', content: '#1f6891' }],
    ['meta', { name: 'apple-mobile-web-app-title', content: 'Slingshot' }],
    [
        'meta',
        { name: 'apple-mobile-web-app-status-bar-style', content: 'black' },
    ],
];
const MARK = 'data-slingshot';
/** Long enough for the first screen to have loaded all it needs. */
const SAVE_AFTER_MS = 3000;

let hasStarted = false;

/**
 * Makes these pages installable and able to open with no signal. Call it in
 * the constructor of the component around all the Slingshot screens: the
 * install tags go away with that component, so the rest of the portal can't be
 * installed by mistake.
 *
 * The worker needs the hashed file names of an optimized build, so with
 * `nx serve` only the tags are added.
 */
export function registerSlingshotOffline(): void {
    const document = inject(DOCUMENT);
    addTags(document);
    inject(DestroyRef).onDestroy(() => removeTags(document));

    if (isDevMode() || hasStarted) return;
    const view = document.defaultView;
    if (!view?.isSecureContext || !('serviceWorker' in view.navigator)) return;
    hasStarted = true;
    void start(view).catch(() => {
        // Without it everything still works, only not without a signal.
        hasStarted = false;
    });
}

function addTags(document: Document): void {
    removeTags(document);
    for (const [tag, attributes] of TAGS) {
        const element = document.createElement(tag);
        for (const [name, value] of Object.entries(attributes)) {
            element.setAttribute(name, value);
        }
        element.setAttribute(MARK, '');
        document.head.append(element);
    }
}

function removeTags(document: Document): void {
    document.head.querySelectorAll(`[${MARK}]`).forEach((tag) => tag.remove());
}

async function start(view: Window): Promise<void> {
    const registration = await view.navigator.serviceWorker.register(WORKER, {
        scope: SCOPE,
        updateViaCache: 'none',
    });
    const worker = await activeWorker(registration);
    const entries = entryFiles(view.document);
    // Told right away, so no other tab clears away the files this page uses.
    worker.postMessage({ type: 'open', entries });
    await quietMoment(view);
    worker.postMessage({
        type: 'save',
        entries,
        loaded: view.performance
            .getEntriesByType('resource')
            .map(({ name }) => name),
        assets: FILES_TO_SAVE.map((file) => `/assets/slingshot/${file}`),
    });
}

/** `serviceWorker.ready` never settles on a page that started outside the scope. */
function activeWorker(
    registration: ServiceWorkerRegistration
): Promise<ServiceWorker> {
    const worker =
        registration.installing ?? registration.waiting ?? registration.active;
    if (!worker) return Promise.reject(new Error('No worker'));
    return new Promise((resolve, reject) => {
        const check = () => {
            if (worker.state === 'activated') resolve(worker);
            if (worker.state === 'redundant') reject(new Error('Replaced'));
        };
        worker.addEventListener('statechange', check);
        check();
    });
}

/** The hashed files that name this release. The worker reads them from the page too. */
function entryFiles(document: Document): string[] {
    const found = Array.from(
        document.querySelectorAll('script[src], link[rel="stylesheet"]'),
        (tag) => tag.getAttribute('src') ?? tag.getAttribute('href') ?? ''
    ).filter((file) => /^\/?(main|styles)-[\w-]+\.(js|css)$/.test(file));
    return [...new Set(found.map((file) => file.replace('/', '')))].sort();
}

function quietMoment(view: Window): Promise<void> {
    return new Promise((resolve) => {
        view.setTimeout(() => {
            // Safari has no `requestIdleCallback`.
            if ('requestIdleCallback' in view) {
                view.requestIdleCallback(() => resolve(), { timeout: 10_000 });
            } else resolve();
        }, SAVE_AFTER_MS);
    });
}
