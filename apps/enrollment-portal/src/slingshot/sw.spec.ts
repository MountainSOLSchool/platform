import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

interface Request {
    method?: string;
    mode?: string;
    url: string;
}

const ORIGIN = 'https://my.mountainsol.org';
const source = readFileSync(resolve(__dirname, 'sw.js'), 'utf8');

/** Runs the worker's file and says whether it takes over a request. */
function answers({ method = 'GET', mode = 'cors', url }: Request): boolean {
    const listeners = new Map<string, (event: object) => void>();
    const self = {
        location: { origin: ORIGIN },
        addEventListener: (name: string, listener: () => void) =>
            listeners.set(name, listener),
    };
    const caches = { open: () => new Promise(() => undefined) };
    new Function('self', 'caches', source)(self, caches);
    const respondWith = jest.fn();
    listeners.get('fetch')?.({
        request: {
            method,
            mode,
            url: new URL(url, ORIGIN).href,
            headers: new Map(),
        },
        respondWith,
    });
    return respondWith.mock.calls.length > 0;
}

it.each(['/slingshot', '/slingshot/', '/slingshot/ideas?topic=air'])(
    'opens %s with no signal',
    (url) => expect(answers({ url, mode: 'navigate' })).toBe(true)
);

it.each(['/', '/classes', '/enroll', '/user/login', '/slingshots'])(
    'leaves the page %s alone',
    (url) => expect(answers({ url, mode: 'navigate' })).toBe(false)
);

it.each([
    '/main-ABCD1234.js',
    '/chunk-DW8-f0u_.js',
    '/media/archivo-latin-wdth-normal-JFHIDIPY.woff2',
    '/assets/slingshot/logo.png',
])('answers for the file %s', (url) => expect(answers({ url })).toBe(true));

it.each([
    '/api/createClass',
    '/donate',
    '/slingshot/sw.js',
    '/assets/header/logo.png',
    'https://fonts.gstatic.com/s/nunitosans/v19/a.woff2',
    'https://www.youtube-nocookie.com/embed/abc',
    'https://i.ytimg.com/vi/abc/hqdefault.jpg',
    'https://firestore.googleapis.com/v1/projects/a',
    'https://us-central1-a.cloudfunctions.net/enroll',
])('leaves the request %s alone', (url) =>
    expect(answers({ url })).toBe(false)
);

it('leaves anything that sends data alone', () => {
    expect(answers({ url: '/chunk-ABCD1234.js', method: 'POST' })).toBe(false);
});

describe('a Mountain SOL photo', () => {
    const PHOTO = `${ORIGIN}/assets/slingshot/footage/leaves.webp`;

    /** The worker with a cache that remembers, and a server that can be lost. */
    function openWorker(server: jest.Mock) {
        const stores = new Map<string, Map<string, unknown>>();
        const caches = {
            keys: async () => [...stores.keys()],
            open: async (name: string) => {
                const store = stores.get(name) ?? new Map<string, unknown>();
                stores.set(name, store);
                return {
                    match: async (url: string) => store.get(url),
                    put: async (url: string, file: unknown) =>
                        store.set(url, file),
                };
            },
        };
        const listeners = new Map<string, (event: object) => void>();
        const self = {
            location: { origin: ORIGIN },
            addEventListener: (name: string, listener: () => void) =>
                listeners.set(name, listener),
        };
        new Function('self', 'caches', 'fetch', source)(self, caches, server);
        return (url: string) =>
            new Promise((resolve, reject) =>
                listeners.get('fetch')?.({
                    request: { method: 'GET', url, headers: new Map() },
                    respondWith: (answer: Promise<unknown>) =>
                        answer.then(resolve, reject),
                })
            );
    }

    const file = (type: string) => ({
        ok: true,
        headers: new Map([['Content-Type', type]]),
        clone: () => `copy of ${type}`,
    });

    it('is kept once it was opened, for when there is no signal', async () => {
        const server = jest.fn().mockResolvedValueOnce(file('image/webp'));
        const open = openWorker(server);
        await open(PHOTO);
        server.mockRejectedValue(new Error('No signal'));
        expect(await open(PHOTO)).toBe('copy of image/webp');
    });

    it.each([
        ['the page sent for a file that is gone', PHOTO, 'text/html'],
        [
            'a small version, saved with the release',
            PHOTO.replace('footage/', 'footage/small/'),
            'image/webp',
        ],
    ])('leaves out %s', async (_, url, type) => {
        const server = jest.fn().mockResolvedValueOnce(file(type));
        const open = openWorker(server);
        await open(url);
        server.mockRejectedValue(new Error('No signal'));
        await expect(open(url)).rejects.toThrow('No signal');
    });
});
