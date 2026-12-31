import type { Project } from '../model';
import { SaveFailedError, StorageFullError } from './errors';

const STORE = 'kv';
const PROJECT = 'project-';
const MEDIA = 'media-';
/** Set by the first save, so removing every project differs from a first visit. */
const HAS_SAVED = 'has-saved';
/** Where all projects were together before each got its own record. */
const OLD_LIST = 'projects';
const DAY = 24 * 60 * 60 * 1000;

interface ProjectRecord {
    project: Project;
    created: number;
}

/** Private tabs in Safari refuse to store a Blob but accept its bytes. */
interface StoredBytes {
    type: string;
    bytes: ArrayBuffer;
}

/** Starts requests in one transaction and passes on what they found. */
type Action<T> = (store: IDBObjectStore, found: (value: T) => void) => void;

/** Holds everything when the browser offers no storage, as some private tabs do. */
const memory = new Map<string, unknown>();
let isMemoryOnly = false;
let connection: Promise<IDBDatabase> | undefined;
let access: Promise<void> | undefined;
const askedFor = new Set<'projects' | 'media'>();

function open(): Promise<IDBDatabase> {
    connection ??= new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('slingshot', 1);
        request.onupgradeneeded = () => request.result.createObjectStore(STORE);
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
            const database = request.result;
            const forget = () => (connection = undefined);
            database.onclose = forget;
            database.onversionchange = () => {
                database.close();
                forget();
            };
            resolve(database);
        };
    });
    return connection;
}

async function attempt<T>(
    mode: IDBTransactionMode,
    action: Action<T>
): Promise<T | undefined> {
    const database = await open();
    return new Promise((resolve, reject) => {
        const transaction = database.transaction(STORE, mode);
        let value: T | undefined;
        let failure: DOMException | null = null;
        transaction.onerror = ({ target }) => {
            failure ??= (target as IDBRequest).error;
        };
        transaction.onabort = () => reject(transaction.error ?? failure);
        transaction.oncomplete = () => resolve(value);
        action(transaction.objectStore(STORE), (found) => (value = found));
    });
}

/** iPhones drop the connection when the page was in the background, so try twice. */
async function run<T>(
    mode: IDBTransactionMode,
    action: Action<T>
): Promise<T | undefined> {
    try {
        return await attempt(mode, action);
    } catch (error) {
        if (isNamed(error, 'QuotaExceededError', 'DataCloneError')) {
            throw error;
        }
        connection = undefined;
        return attempt(mode, action);
    }
}

function isNamed(error: unknown, ...names: string[]): boolean {
    return names.includes((error as DOMException | null)?.name ?? '');
}

/** Decides once per visit whether this browser can store anything. */
function checkAccess(): Promise<void> {
    access ??= run('readonly', (store) => store.count()).then(
        () => undefined,
        () => {
            isMemoryOnly = true;
        }
    );
    return access;
}

function get<T>(
    store: IDBObjectStore,
    key: string,
    then: (value: T | undefined) => void
): void {
    const request = store.get(key);
    request.onsuccess = () => then(request.result as T | undefined);
}

function getRecords(
    store: IDBObjectStore,
    then: (records: ProjectRecord[]) => void
): void {
    const range = IDBKeyRange.bound(PROJECT, `${PROJECT}\uffff`);
    const request = store.getAll(range);
    request.onsuccess = () => then(request.result as ProjectRecord[]);
}

/** A change to what is saved, with failures the screens can explain. */
async function change(action: Action<void>): Promise<void> {
    try {
        await run('readwrite', action);
    } catch (error) {
        throw saveError(error);
    }
}

function saveError(error: unknown): Error {
    console.warn('Saving failed', error);
    return isNamed(error, 'QuotaExceededError')
        ? new StorageFullError()
        : new SaveFailedError();
}

/** Asks the browser not to clear the work away. True when it agreed. */
export async function keepStorage(): Promise<boolean> {
    await checkAccess();
    if (isMemoryOnly) {
        return false;
    }
    try {
        return (
            (await navigator.storage.persisted()) ||
            (await navigator.storage.persist())
        );
    } catch {
        // Older browsers have no such request, and saving still works.
        return false;
    }
}

/** Again at the first recording, because browsers agree more readily by then. */
function keepStorageOnce(reason: 'projects' | 'media'): void {
    if (!askedFor.has(reason)) {
        askedFor.add(reason);
        void keepStorage();
    }
}

/** False when the work is lost once this page is closed. */
export async function isStorageLasting(): Promise<boolean> {
    await checkAccess();
    return !isMemoryOnly;
}

export async function saveMedia(blob: Blob): Promise<string> {
    await checkAccess();
    const random = Math.random().toString(36).slice(2, 10);
    const key = `${MEDIA}${Date.now()}-${random}`;
    if (isMemoryOnly) {
        memory.set(key, blob);
        return key;
    }
    try {
        await run<void>('readwrite', (store) => store.put(blob, key));
    } catch (error) {
        if (isNamed(error, 'QuotaExceededError')) {
            throw saveError(error);
        }
        const bytes = await blob.arrayBuffer().catch((unreadable) => {
            throw saveError(unreadable);
        });
        await change((store) => store.put({ type: blob.type, bytes }, key));
    }
    keepStorageOnce('media');
    return key;
}

export async function loadMedia(key: string): Promise<Blob | undefined> {
    await checkAccess();
    const value = isMemoryOnly
        ? memory.get(key)
        : await run<unknown>('readonly', (store, found) =>
              get(store, key, found)
          );
    if (value instanceof Blob) {
        return value;
    }
    const stored = value as StoredBytes | undefined;
    return stored && new Blob([stored.bytes], { type: stored.type });
}

export async function deleteMedia(key: string): Promise<void> {
    await checkAccess();
    memory.delete(key);
    if (!isMemoryOnly) {
        await change((store) => store.delete(key));
    }
}

/**
 * Newest first. Undefined when nothing was ever saved here. Rejects when the
 * projects are there but could not be read.
 */
export async function loadProjects(): Promise<Project[] | undefined> {
    await checkAccess();
    if (isMemoryOnly) {
        return memory.has(HAS_SAVED)
            ? inOrder(
                  [...memory]
                      .filter(([key]) => key.startsWith(PROJECT))
                      .map(([, record]) => record as ProjectRecord)
              )
            : undefined;
    }
    await run<void>('readwrite', splitOldList);
    const projects = await run<Project[] | undefined>(
        'readonly',
        (store, found) =>
            get(store, HAS_SAVED, (hasSaved) => {
                if (hasSaved) {
                    getRecords(store, (records) => found(inOrder(records)));
                }
            })
    );
    void run<void>('readwrite', deleteUnused).catch(() => undefined);
    return projects;
}

/** Leaves other projects alone, so two tabs can each save their own. */
export async function saveProject(project: Project): Promise<void> {
    const key = PROJECT + project.id;
    // A copy, as the project may change before the transaction begins.
    const copy = JSON.parse(JSON.stringify(project)) as Project;
    const now = Date.now();
    await checkAccess();
    if (isMemoryOnly) {
        const before = memory.get(key) as ProjectRecord | undefined;
        memory.set(key, { project: copy, created: before?.created ?? now });
        memory.set(HAS_SAVED, true);
        return;
    }
    await change((store) =>
        get<ProjectRecord>(store, key, (before) => {
            const created = before?.created ?? now;
            store.put({ project: copy, created }, key);
            store.put(true, HAS_SAVED);
        })
    );
    keepStorageOnce('projects');
}

export async function removeProject(id: string): Promise<void> {
    await checkAccess();
    if (isMemoryOnly) {
        memory.delete(PROJECT + id);
        memory.set(HAS_SAVED, true);
        return;
    }
    await change((store) => {
        store.delete(PROJECT + id);
        store.put(true, HAS_SAVED);
    });
}

function inOrder(records: ProjectRecord[]): Project[] {
    return [...records]
        .sort((a, b) => b.created - a.created)
        .map(({ project }) => project);
}

function splitOldList(store: IDBObjectStore): void {
    get<Project[]>(store, OLD_LIST, (projects) => {
        if (!projects) {
            return;
        }
        const now = Date.now();
        projects.forEach((project, i) =>
            store.put({ project, created: now - i }, PROJECT + project.id)
        );
        store.put(true, HAS_SAVED);
        store.delete(OLD_LIST);
    });
}

/** Leaves recent recordings alone: another tab may be about to use them. */
export function findUnused(
    keys: string[],
    projects: Project[],
    now: number
): string[] {
    const used = new Set(
        projects.flatMap(({ music, scenes }) => [
            music?.key,
            ...scenes.flatMap(({ clip, voice }) => [clip?.key, voice?.key]),
        ])
    );
    return keys.filter((key) => {
        const savedAt = parseInt(key.slice(MEDIA.length), 10);
        return key.startsWith(MEDIA) && !used.has(key) && now - savedAt > DAY;
    });
}

/** All in one transaction, so no project can be saved in between. */
function deleteUnused(store: IDBObjectStore): void {
    getRecords(store, (records) => {
        const projects = records.map(({ project }) => project);
        const request = store.getAllKeys();
        request.onsuccess = () =>
            findUnused(
                request.result.map(String),
                projects,
                Date.now()
            ).forEach((key) => store.delete(key));
    });
}
