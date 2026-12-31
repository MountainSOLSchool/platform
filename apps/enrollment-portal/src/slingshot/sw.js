/*
 * Lets the Slingshot video maker open with no signal.
 *
 * It answers for /slingshot only (`Service-Worker-Allowed` in firebase.json
 * allows that scope), and never for the pages where families enroll and pay.
 * Each release is saved whole in a cache of its own, so a saved page always
 * has the scripts it was built with. Students' projects are in IndexedDB,
 * which this file must never touch.
 *
 * To switch it off for everyone, set IS_ON to false and release. Each phone
 * then deletes the saved copy and this worker the next time it opens
 * Slingshot. Do that at least a few months before deleting this file.
 */
const IS_ON = true;

const PAGE = '/slingshot';
const RELEASE = 'slingshot-release-';
/** Mountain SOL photos, each kept once a student has used it. */
const PHOTOS = 'slingshot-photos';
const NOTES = 'slingshot-notes';
const NOTES_KEY = '/slingshot/notes';
/** On a weak signal, how long to wait before opening the saved copy. */
const WAIT_MS = 4000;
/** Used once the saved copy is known to be old, so nobody is stuck on it. */
const LONG_WAIT_MS = 20_000;
const CHECK_ASSETS_MS = 24 * 60 * 60 * 1000;

/** The build's own files: scripts, styles, and in `media` the fonts. */
const HASHED = /^\/(?:media\/)?[\w.-]+-[\w-]{8}\.(?:js|css|wasm|woff2)$/;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
    event.waitUntil(IS_ON ? self.clients.claim() : switchOff());
});

if (IS_ON) {
    self.addEventListener('fetch', (event) => {
        const { request } = event;
        if (request.method !== 'GET' || request.headers.has('range')) return;
        const url = new URL(request.url);
        if (request.mode === 'navigate') {
            if (isSlingshotPage(url)) event.respondWith(openPage(request));
        } else if (isSavedKind(url)) {
            event.respondWith(savedOrFetched(request));
        }
    });

    self.addEventListener('message', (event) => {
        const { type } = event.data ?? {};
        if (type !== 'open' && type !== 'save') return;
        const id = releaseId(event.data.entries);
        if (!id || !event.source) return;
        const isOpen = updateNotes((notes) => {
            notes.pages[event.source.id] = id;
        });
        event.waitUntil(
            type === 'open' ? isOpen : isOpen.then(() => save(id, event.data))
        );
    });
}

async function switchOff() {
    const names = await caches.keys();
    await Promise.all(names.filter(isOurs).map((name) => caches.delete(name)));
    await self.registration.unregister();
}

const isOurs = (cacheName) => cacheName.startsWith('slingshot-');

const isSlingshotPage = ({ origin, pathname }) =>
    origin === self.location.origin &&
    (pathname === PAGE || pathname.startsWith(`${PAGE}/`));

const isAsset = ({ pathname }) => pathname.startsWith('/assets/slingshot/');

/** The small versions are in a folder below, and saved with the release. */
const isPhoto = ({ pathname }) =>
    /^\/assets\/slingshot\/footage\/[^/]+$/.test(pathname);

const isSavedKind = (url) =>
    url.origin === self.location.origin &&
    (HASHED.test(url.pathname) || isAsset(url));

// Opening pages and files

async function openPage(request) {
    const { isOld, newest } = await readNotes();
    const saved =
        newest && (await (await caches.open(RELEASE + newest)).match(PAGE));
    if (!saved) return fetch(request);
    const wait = isOld ? LONG_WAIT_MS : WAIT_MS;
    try {
        const response = await Promise.race([
            fetch(request),
            new Promise((_, reject) => setTimeout(reject, wait)),
        ]);
        const isRedirect = response.type === 'opaqueredirect';
        return response.ok || isRedirect ? response : saved;
    } catch {
        return saved;
    }
}

async function savedOrFetched(request) {
    const saved = await findSaved(request.url);
    if (saved) return saved;
    const response = await fetch(request);
    if (isPhoto(new URL(request.url)) && isRealFile(response)) {
        await keepPhoto(request.url, response.clone());
    }
    return response;
}

/** So a video with it can be watched and made without a signal later. */
async function keepPhoto(url, response) {
    try {
        await (await caches.open(PHOTOS)).put(url, response);
    } catch {
        // The phone is full. The photo still shows.
    }
}

/** Hashed names never change meaning. For the rest, the newest copy is best. */
async function findSaved(url) {
    const { newest } = await readNotes();
    const names = (await caches.keys()).filter(
        (name) => name.startsWith(RELEASE) || name === PHOTOS
    );
    names.sort((a) => (a === RELEASE + newest ? -1 : 0));
    for (const name of names) {
        const found = await (await caches.open(name)).match(url);
        if (found) return found;
    }
    return undefined;
}

// Saving a release

/** The page and the server agree on a release when these files are the same. */
const releaseId = (entries) =>
    [...new Set(entries)]
        .sort()
        .join('+')
        .replace(/[^\w.+-]/g, '');

const releaseOf = (html) =>
    releaseId(html.match(/\b(?:main|styles)-[\w-]+\.(?:js|css)\b/g) ?? []);

let saving = Promise.resolve();

/** One at a time, so two tabs don't download the same files twice. */
function save(id, request) {
    saving = saving.then(() => saveRelease(id, request)).catch(() => undefined);
    return saving;
}

async function saveRelease(id, { loaded, assets }) {
    const response = await fetch(PAGE, { cache: 'no-store' });
    if (!response.ok) return;
    const html = await response.text();
    if (releaseOf(html) !== id) {
        // This page is from an older release, whose files are gone from the
        // server. The next page to open gets the new one, and saves that.
        await updateNotes((notes) => (notes.isOld = true));
        return;
    }

    const cache = await caches.open(RELEASE + id);
    await saveScripts(cache, html, loaded);
    // A release that came out in between may have left files missing.
    const after = await fetch(PAGE, { cache: 'no-store' });
    if (releaseOf(await after.text()) !== id) return;
    await cache.put(
        PAGE,
        new Response(html, { headers: { 'Content-Type': 'text/html' } })
    );
    // From here on the release opens without a signal. Pictures that fail are
    // tried again the next time.
    const { checkedAssets = {} } = await updateNotes((notes) => {
        notes.newest = id;
        notes.isOld = false;
    });
    await clearOldReleases();

    const isCheckDue = Date.now() - (checkedAssets[id] ?? 0) > CHECK_ASSETS_MS;
    const isEachSaved = await inTurns(assets, (path) =>
        saveAsset(cache, path, isCheckDue)
    );
    if (isCheckDue && isEachSaved.every(Boolean)) {
        await updateNotes((notes) => {
            notes.checkedAssets = { [id]: Date.now() };
        });
    }
}

/**
 * Finds every script Slingshot can ask for by reading the ones it has. The
 * start is the script that registers this worker, and the ones that lead to
 * it. From there every import counts, including those for later. The portal's
 * shared scripts also name all its other pages, so for them only what they
 * can't run without counts.
 */
async function saveScripts(cache, html, loaded) {
    const texts = new Map();
    const read = async (path) => {
        if (!texts.has(path)) {
            const response = await saveHashed(cache, path);
            const isText = /\.(js|css)$/.test(path);
            texts.set(path, isText ? ((await response?.text()) ?? '') : '');
        }
        return texts.get(path);
    };
    const walk = async (paths, seen, withLater) => {
        let next = paths;
        while (next.length) {
            const found = new Set();
            await inTurns(next, async (path) => {
                seen.add(path);
                const { needed, later } = importsIn(await read(path), path);
                for (const each of withLater ? [...needed, ...later] : needed) {
                    if (!seen.has(each)) found.add(each);
                }
            });
            next = [...found].filter((path) => !seen.has(path));
        }
        return seen;
    };

    const shared = await walk(filesInPage(html), new Set(), false);
    const own = loaded
        .map((url) => new URL(url))
        .filter(({ origin }) => origin === self.location.origin)
        .map(({ pathname }) => pathname)
        .filter((path) => HASHED.test(path) && path.endsWith('.js'))
        .filter((path) => !shared.has(path));
    // Opened from another page of the portal, that page's scripts are among
    // them. Read those without saving them.
    const sources = new Map(
        await inTurns([...new Set(own)], async (path) => [
            path,
            (await (await findOrFetch(path))?.text()) ?? '',
        ])
    );
    const starts = new Set(
        [...sources.keys()].filter((path) =>
            sources.get(path).includes('/slingshot/sw.js')
        )
    );
    if (!starts.size) throw new Error('No Slingshot script to start from');
    for (let size = 0; size !== starts.size;) {
        size = starts.size;
        for (const [path, text] of sources) {
            const { needed, later } = importsIn(text, path);
            if ([...needed, ...later].some((each) => starts.has(each))) {
                starts.add(path);
            }
        }
    }
    await walk([...starts], new Set(shared), true);
}

function filesInPage(html) {
    const names = html.match(/(?:src|href)="[^"]+"/g) ?? [];
    return [
        ...new Set(
            names
                .map((name) => name.replace(/^\w+="\/?|"$/g, ''))
                .map((name) => `/${name}`)
                .filter((path) => HASHED.test(path))
        ),
    ];
}

/** `needed` runs at once, `later` is what `import()` asks for. */
function importsIn(text, from) {
    const needed = [];
    const later = [];
    const base = new URL(from, self.location.origin);
    const names =
        /(import\(\s*)?["'`(]([\w./-]+-[\w-]{8}\.(?:js|css|wasm|woff2))\\?["'`)]/g;
    for (const [, isLater, name] of text.matchAll(names)) {
        const path = new URL(name, base).pathname;
        if (HASHED.test(path)) (isLater ? later : needed).push(path);
    }
    return { needed, later };
}

async function saveHashed(cache, path) {
    const saved = await cache.match(path);
    if (saved) return saved;
    const response = await findOrFetch(path);
    if (response) await cache.put(path, response.clone());
    return response;
}

async function findOrFetch(path) {
    const saved = await findSaved(new URL(path, self.location.origin).href);
    if (saved) return saved;
    const response = await fetch(path);
    if (!response.ok) throw new Error(`${response.status} for ${path}`);
    return isRealFile(response) ? response : undefined;
}

/**
 * For a file that isn't there, Hosting sends the app's page. That's fine for
 * text in a script that only looks like one of our file names.
 */
const isRealFile = (response) =>
    response.ok &&
    !response.headers.get('Content-Type')?.startsWith('text/html');

async function saveAsset(cache, path, isCheckDue) {
    if (!isCheckDue && (await cache.match(path))) return true;
    try {
        // Asks the server, which only sends it again if it changed.
        const response = await fetch(path, { cache: 'no-cache' });
        if (!isRealFile(response)) return false;
        await cache.put(path, response);
        return true;
    } catch {
        return false;
    }
}

/** A page left open keeps the release it was opened with. */
async function clearOldReleases() {
    const open = await self.clients.matchAll({ includeUncontrolled: true });
    const openIds = new Set(open.map(({ id }) => id));
    const { newest, pages } = await updateNotes((notes) => {
        notes.pages = Object.fromEntries(
            Object.entries(notes.pages).filter(([page]) => openIds.has(page))
        );
    });
    const inUse = [newest, ...Object.values(pages)].map((id) => RELEASE + id);
    const names = await caches.keys();
    await Promise.all(
        names
            .filter((name) => name.startsWith(RELEASE) && !inUse.includes(name))
            .map((name) => caches.delete(name))
    );
}

async function inTurns(items, work) {
    const results = [];
    const queue = [...items.entries()];
    const run = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
            results[next[0]] = await work(next[1]);
        }
    };
    await Promise.all(Array.from({ length: 6 }, run));
    return results;
}

// What it remembers between runs: browsers stop a worker when it's idle

async function readNotes() {
    const saved = await (await caches.open(NOTES)).match(NOTES_KEY);
    return saved ? saved.json() : { pages: {} };
}

let writing = Promise.resolve();

function updateNotes(change) {
    const update = async () => {
        const notes = await readNotes();
        change(notes);
        await (
            await caches.open(NOTES)
        ).put(NOTES_KEY, new Response(JSON.stringify(notes)));
        return notes;
    };
    const updated = writing.then(update);
    writing = updated.catch(() => undefined);
    return updated;
}
