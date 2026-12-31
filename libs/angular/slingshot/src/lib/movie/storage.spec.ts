import {
    deleteMedia,
    findUnused,
    isStorageLasting,
    loadMedia,
    loadProjects,
    saveMedia,
    removeProject,
    saveProject,
    keepStorage,
} from './storage';
import { testClip, testProject } from './testing';

const DAY = 24 * 60 * 60 * 1000;

describe('findUnused', () => {
    const now = 1_800_000_000_000;
    const old = `media-${now - 2 * DAY}-abc`;

    it('finds old recordings no project uses, and nothing else', () => {
        const fresh = `media-${now - 1000}-abc`;
        expect(findUnused([old, fresh, 'projects'], [], now)).toEqual([old]);
    });

    it('keeps clips, voices and music in use', () => {
        const voice = { key: `${old}v`, duration: 1 };
        const project = {
            ...testProject([{ clip: testClip({ key: old }), voice }]),
            music: { key: `${old}m`, name: 'Mine', duration: 60 },
        };
        const keys = [old, `${old}v`, `${old}m`];
        expect(findUnused(keys, [project], now)).toEqual([]);
    });
});

describe('without IndexedDB, as here', () => {
    it('keeps the work while the page is open, and says it will not last', async () => {
        const blob = new Blob(['x'], { type: 'video/mp4' });
        const key = await saveMedia(blob);
        expect(await loadMedia(key)).toBe(blob);
        await deleteMedia(key);
        expect(await loadMedia(key)).toBeUndefined();
        expect(await isStorageLasting()).toBe(false);
    });

    it('saves a copy of each project, newest first', async () => {
        jest.useFakeTimers({ now: 1000 });
        expect(await loadProjects()).toBeUndefined();
        const older = { ...testProject([]), id: 'older' };
        await saveProject(older);
        jest.setSystemTime(2000);
        await saveProject({ ...testProject([]), id: 'newer' });
        await saveProject({ ...older, title: 'Again' });
        older.title = 'Changed later';
        const saved = await loadProjects();
        expect(saved?.map(({ id, title }) => [id, title])).toEqual([
            ['newer', 'Test'],
            ['older', 'Again'],
        ]);
        jest.useRealTimers();
    });

    it('tells removing everything from a first visit', async () => {
        await removeProject('older');
        await removeProject('newer');
        expect(await loadProjects()).toEqual([]);
    });

    it('does not claim to keep anything', async () => {
        expect(await keepStorage()).toBe(false);
    });
});
