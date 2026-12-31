import { TestBed } from '@angular/core/testing';
import type { Project, VideoClip, Voice } from '../model';
import {
    deleteMedia,
    loadProjects,
    removeProject,
    saveProject,
} from '../movie';
import { blankProject, scenesFor } from './project';
import { SlingshotStore, type Take } from './slingshot-store';

jest.mock('../movie', () => ({
    deleteMedia: jest.fn().mockResolvedValue(undefined),
    loadProjects: jest.fn(),
    removeProject: jest.fn().mockResolvedValue(undefined),
    saveProject: jest.fn().mockResolvedValue(undefined),
}));

const clip = (key: string): VideoClip => ({
    kind: 'video',
    key,
    duration: 9,
    start: 0,
    poster: '',
});
const voice = (key: string): Voice => ({ key, duration: 3 });

function filmed(id = 'a'): Project {
    const scenes = scenesFor('fix', {});
    scenes[0].clip = clip(`${id}-old`);
    scenes[1].voice = voice(`${id}-voice`);
    return { ...blankProject(id), ideaId: 'own', layoutId: 'fix', scenes };
}

async function storeWith(projects?: Project[]): Promise<SlingshotStore> {
    jest.mocked(loadProjects).mockResolvedValue(projects);
    TestBed.configureTestingModule({ providers: [SlingshotStore] });
    const store = TestBed.inject(SlingshotStore);
    await store.ready;
    return store;
}

/** What another tab saved, then a look at this one again. */
async function comeBackTo(projects: Project[]): Promise<void> {
    jest.mocked(loadProjects).mockResolvedValue(projects);
    document.dispatchEvent(new Event('visibilitychange'));
    await settle();
}

const settle = () => new Promise((done) => setTimeout(done));
const lastSaved = () => jest.mocked(saveProject).mock.lastCall?.[0];

function heldSave(): () => void {
    let finish: () => void = () => undefined;
    jest.mocked(saveProject).mockReturnValueOnce(
        new Promise((resolve) => (finish = resolve))
    );
    return () => finish();
}

beforeEach(() => {
    jest.clearAllMocks();
    URL.createObjectURL = jest.fn(() => 'blob:made');
    URL.revokeObjectURL = jest.fn();
});
afterEach(() => jest.useRealTimers());

it('keeps the example apart, unsaved and whole again next time', async () => {
    const store = await storeWith([filmed()]);
    expect(store.projects().map(({ id }) => id)).toEqual(['a']);
    store.rename('example', 'Changed');
    store.remove('example');
    await store.saveNow();
    expect(store.example()?.title).toBe('Changed');
    expect(saveProject).not.toHaveBeenCalled();
    expect(removeProject).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const next = await storeWith([filmed()]);
    expect(next.example()?.title).toBe('Fixing our muddy trail');
});

it('opens an untouched new video again instead of adding another', async () => {
    const store = await storeWith([]);
    expect(store.start().id).toBe(store.start().id);
    expect(store.projects()).toHaveLength(1);
});

it('does not write anything over videos it could not read', async () => {
    jest.mocked(loadProjects).mockRejectedValue(new Error('broken'));
    TestBed.configureTestingModule({ providers: [SlingshotStore] });
    const store = TestBed.inject(SlingshotStore);
    await store.ready;
    await store.saveNow();
    expect(saveProject).not.toHaveBeenCalled();
    expect(store.saveProblem()).toContain('couldn’t be opened');
});

describe('saving', () => {
    it('saves once after a burst of typing, and only that project', async () => {
        const store = await storeWith([filmed(), filmed('b')]);
        jest.useFakeTimers();
        store.answer('a', 'why', 'I');
        store.answer('a', 'why', 'I care');
        expect(saveProject).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(1000);
        expect(saveProject).toHaveBeenCalledTimes(1);
        expect(lastSaved()).toMatchObject({
            id: 'a',
            answers: { why: 'I care' },
        });
    });

    it('saves at once when the page is hidden', async () => {
        const store = await storeWith([filmed()]);
        store.rename('a', 'My creek');
        const hidden = jest
            .spyOn(document, 'hidden', 'get')
            .mockReturnValue(true);
        document.dispatchEvent(new Event('visibilitychange'));
        hidden.mockRestore();
        await settle();
        expect(lastSaved()?.title).toBe('My creek');
    });

    it('saves what changed while an earlier save was still going', async () => {
        const store = await storeWith([filmed()]);
        const finish = heldSave();
        store.rename('a', 'One');
        const saving = store.saveNow();
        await settle();
        store.rename('a', 'Two');
        finish();
        await saving;
        await store.saveNow();
        expect(lastSaved()?.title).toBe('Two');
    });

    it('says so until it works, and keeps trying', async () => {
        const store = await storeWith([filmed()]);
        jest.useFakeTimers();
        jest.mocked(saveProject)
            .mockRejectedValueOnce(new Error('odd'))
            .mockRejectedValueOnce(
                Object.assign(new Error(), { name: 'StorageFullError' })
            );
        store.setClip('a', 0, clip('new'));
        await jest.advanceTimersByTimeAsync(0);
        expect(store.saveProblem()).toContain('isn’t saved');
        expect(store.saveProblem()).not.toContain('out of space');
        await jest.advanceTimersByTimeAsync(5000);
        expect(store.saveProblem()).toContain('out of space');
        expect(deleteMedia).not.toHaveBeenCalled();
        await jest.advanceTimersByTimeAsync(5000);
        expect(store.saveProblem()).toBe('');
        expect(deleteMedia).toHaveBeenCalledWith('a-old');
    });

    it('deletes a replaced clip only after the new one is saved', async () => {
        const store = await storeWith([filmed()]);
        const finish = heldSave();
        store.setClip('a', 0, clip('new'));
        await settle();
        expect(deleteMedia).not.toHaveBeenCalled();
        finish();
        await settle();
        expect(jest.mocked(deleteMedia).mock.calls).toEqual([['a-old']]);
    });

    it('deletes a video with its recordings', async () => {
        const store = await storeWith([filmed()]);
        store.remove('a');
        await settle();
        expect(removeProject).toHaveBeenCalledWith('a');
        expect(jest.mocked(deleteMedia).mock.calls.flat()).toEqual([
            'a-old',
            'a-voice',
        ]);
    });
});

describe('with another tab open', () => {
    it('takes over what the other tab saved', async () => {
        const store = await storeWith([filmed(), filmed('b')]);
        const untouched = store.find('a');
        await comeBackTo([
            filmed('new'),
            filmed(),
            { ...filmed('b'), title: 'Theirs' },
        ]);
        expect(store.projects().map(({ id }) => id)).toEqual(['new', 'a', 'b']);
        expect(store.find('b')?.title).toBe('Theirs');
        expect(store.find('a')).toBe(untouched);
    });

    it('keeps words typed here that are not saved yet', async () => {
        const store = await storeWith([filmed(), filmed('b')]);
        store.answer('a', 'why', 'Typing');
        await comeBackTo([
            { ...filmed(), title: 'Old' },
            { ...filmed('b'), title: 'Theirs' },
        ]);
        expect(store.find('a')?.answers.why).toBe('Typing');
        expect(store.find('b')?.title).toBe('Theirs');
    });

    it('keeps a change that was saved while the list was loading', async () => {
        const store = await storeWith([filmed()]);
        let arrive: (projects: Project[]) => void = () => undefined;
        jest.mocked(loadProjects).mockReturnValueOnce(
            new Promise((resolve) => (arrive = resolve))
        );
        document.dispatchEvent(new Event('visibilitychange'));
        store.rename('a', 'Mine');
        await store.saveNow();
        arrive([filmed()]);
        await settle();
        expect(store.find('a')?.title).toBe('Mine');
    });

    it('lets go of a project the other tab deleted', async () => {
        const store = await storeWith([filmed()]);
        await comeBackTo([]);
        expect(store.find('a')).toBeUndefined();
        await store.saveNow();
        expect(saveProject).not.toHaveBeenCalled();
    });
});

describe('a second take', () => {
    const take = (changes: Partial<Take> = {}): Take => ({
        projectId: 'a',
        replaces: 'a-old',
        clip: clip('new'),
        wasCutShort: false,
        ...changes,
    });

    it('keeps the old clip until the new one is accepted', async () => {
        const store = await storeWith([filmed()]);
        store.offer(take());
        expect(store.find('a')?.scenes[0].clip?.key).toBe('a-old');
        expect(store.takeFor(store.find('a')?.scenes[0].clip)).toEqual(take());
        store.accept(take({ ...store.takeFor(clip('a-old')) }));
        await settle();
        expect(store.find('a')?.scenes[0].clip?.key).toBe('new');
        expect(jest.mocked(deleteMedia).mock.calls).toEqual([['a-old']]);
    });

    it('deletes only the new clip when the old one is kept', async () => {
        const store = await storeWith([filmed()]);
        const offered = take();
        store.offer(offered);
        store.decline(offered);
        await settle();
        expect(store.find('a')?.scenes[0].clip?.key).toBe('a-old');
        expect(store.takeFor(clip('a-old'))).toBeUndefined();
        expect(jest.mocked(deleteMedia).mock.calls).toEqual([['new']]);
    });

    it('works the same for a voice', async () => {
        const store = await storeWith([filmed()]);
        const offered = take({
            replaces: 'a-voice',
            clip: undefined,
            voice: voice('better'),
        });
        store.offer(offered);
        store.accept(offered);
        await settle();
        expect(store.find('a')?.scenes[1].voice?.key).toBe('better');
        expect(jest.mocked(deleteMedia).mock.calls).toEqual([['a-voice']]);
    });

    it('goes along when its scene moves to another layout', async () => {
        const store = await storeWith([filmed()]);
        const offered = take();
        store.offer(offered);
        store.chooseLayout('a', 'talk');
        store.accept(offered);
        const keys = store.find('a')?.scenes.map((scene) => scene.clip?.key);
        expect(keys).toContain('new');
        expect(keys).not.toContain('a-old');
    });
});

it('asks about people again after a new recording, not after footage', async () => {
    const store = await storeWith([filmed()]);
    store.check('a', 'consent', true);
    store.setClip('a', 1, { kind: 'photo', src: '/creek.jpg' });
    expect(store.find('a')?.checks['consent']).toBe(true);
    store.setClip('a', 2, clip('people'));
    expect(store.find('a')?.checks['consent']).toBe(false);
});

it('forgets a finished video when something in it changes', async () => {
    const store = await storeWith([filmed()]);
    store.keepMade('a', new Blob(['x']));
    store.check('a', 'heart', true);
    expect(store.find('a')?.isMade).toBe(true);
    expect(store.hasMade('a')).toBe(true);
    store.setWords('a', 0, 'New words');
    expect(store.find('a')?.isMade).toBe(false);
    expect(store.hasMade('a')).toBe(false);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:made');
});

it('keeps a name the student chose when the idea changes', async () => {
    const store = await storeWith([filmed()]);
    store.chooseIdea('a', 'own');
    expect(store.find('a')?.title).toBe('My video');
    store.chooseIdea('a', 'bank');
    expect(store.find('a')?.title).toBe('Muddy creeks');
    store.rename('a', 'Our creek');
    store.chooseIdea('a', 'own');
    expect(store.find('a')?.title).toBe('Our creek');
});
