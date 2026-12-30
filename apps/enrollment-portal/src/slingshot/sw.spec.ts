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
    '/assets/slingshot/card.jpg',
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
