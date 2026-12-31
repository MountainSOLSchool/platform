import { Blob as NodeBlob } from 'node:buffer';
import { scenesFor } from '../state/project';
import type { Project } from '../model';
import { openDraft, packDraft } from './draft-file';
import { deleteMedia, loadMedia, saveMedia } from './storage';
import { crc32, packZip, readZip } from './zip';

jest.mock('./storage', () => ({
    deleteMedia: jest.fn().mockResolvedValue(undefined),
    loadMedia: jest.fn(),
    saveMedia: jest.fn(),
}));

// The test browser's own Blob can't be read.
globalThis.Blob = NodeBlob as unknown as typeof Blob;

const text = (words: string, type = 'text/plain') =>
    new Blob([words], { type });

function filmed(): Project {
    const scenes = scenesFor('fix', { problem: 'Mud' });
    scenes[0].clip = {
        kind: 'video',
        key: 'media-1',
        duration: 9,
        start: 2,
        poster: 'data:image/jpeg;base64,AAAA',
    };
    scenes[0].voice = { key: 'media-2', duration: 3 };
    return {
        id: 'old',
        title: 'Our trail',
        ideaId: 'bank',
        answers: { problem: 'Mud' },
        layoutId: 'fix',
        scenes,
        captions: true,
        checks: { consent: true },
        isMade: true,
    };
}

const draftWith = (project: unknown, types: Record<string, string> = {}) =>
    packZip([
        {
            name: 'draft.json',
            blob: text(JSON.stringify({ version: 1, project, types })),
        },
        { name: 'media-1', blob: text('clip') },
    ]);

beforeEach(() => {
    jest.clearAllMocks();
    let count = 0;
    jest.mocked(saveMedia).mockImplementation(async () => `new-${++count}`);
    jest.mocked(loadMedia).mockImplementation(async (key) =>
        text(key, key === 'media-1' ? 'video/mp4' : 'audio/mp4')
    );
});

it('knows the standard checksum', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
});

it('gives back every file it packed', async () => {
    const files = await readZip(
        await packZip([
            { name: 'a', blob: text('one') },
            { name: 'é', blob: text('') },
        ])
    );
    expect([...files.keys()]).toEqual(['a', 'é']);
    expect(await files.get('a')?.text()).toBe('one');
});

it('moves a video with its recordings, under new names', async () => {
    const project = filmed();
    const opened = await openDraft(await packDraft(project), 'new');
    const { isMade, ...kept } = project;
    expect(isMade).toBe(true);
    expect(opened).toEqual({
        ...kept,
        id: 'new',
        answers: { problem: 'Mud', why: '', fix: '', act: '' },
        scenes: project.scenes.map((scene, k) =>
            k
                ? scene
                : {
                      ...scene,
                      clip: { ...scene.clip, key: 'new-1' },
                      voice: { ...scene.voice, key: 'new-2' },
                  }
        ),
    });
    expect(jest.mocked(saveMedia).mock.calls[0][0].type).toBe('video/mp4');
});

it.each([
    ['another kind of file', text('hello')],
    ['someone else’s zip', packZip([{ name: 'notes', blob: text('x') }])],
])('refuses %s', async (_, file) => {
    await expect(openDraft(await file, 'new')).rejects.toThrow(
        'could not be opened'
    );
});

it('takes only what a video can hold from a changed file', async () => {
    const project = filmed();
    Object.assign(project.scenes[0], { seconds: 9999, name: '<b>Hi</b>' });
    Object.assign(project.scenes[0].clip ?? {}, {
        poster: 'x) url(https://example.com',
        start: 50,
    });
    Object.assign(project.scenes[1], {
        clip: { kind: 'photo', src: 'https://example.com/a.jpg' },
    });
    const opened = await openDraft(
        await draftWith(
            { ...project, ideaId: 'nope', isExample: true },
            { 'media-1': 'video/mp4' }
        ),
        'new'
    );
    expect(opened.ideaId).toBe('');
    expect(opened.isExample).toBeUndefined();
    expect(opened.scenes[0]).toMatchObject({ name: 'Opening', seconds: 6 });
    expect(opened.scenes[0].clip).toMatchObject({ poster: '', start: 9 });
    expect(opened.scenes[0].voice).toBeUndefined();
    expect(opened.scenes[1].clip).toBeUndefined();
});

it('leaves nothing behind when the phone is full', async () => {
    const file = await packDraft(filmed());
    jest.mocked(saveMedia)
        .mockResolvedValueOnce('new-1')
        .mockRejectedValueOnce(new Error('full'));
    await expect(openDraft(file, 'new')).rejects.toThrow('full');
    expect(deleteMedia).toHaveBeenCalledWith('new-1');
});

it('moves music, sound levels, caption looks and word times', async () => {
    const project = filmed();
    project.music = {
        trackId: 'river',
        key: 'media-3',
        name: 'River',
        duration: 61,
        artist: 'Pat',
        license: 'CC BY 4.0',
    };
    project.levels = { voice: 1.2, clip: 0, music: 0.5 };
    project.captionStyle = { font: 'archivo', x: 0.4, y: 0.3, tilt: -6 };
    project.scenes[0].isClipMuted = true;
    project.scenes[0].voice = {
        key: 'media-2',
        duration: 3,
        spoken: {
            text: 'Our trail',
            times: [
                [0.2, 0.5],
                [0.5, 1.1],
            ],
        },
    };
    const opened = await openDraft(await packDraft(project), 'new');
    expect(opened.music).toEqual({ ...project.music, key: 'new-3' });
    expect(opened.levels).toEqual(project.levels);
    expect(opened.captionStyle).toEqual(project.captionStyle);
    expect(opened.scenes[0].isClipMuted).toBe(true);
    expect(opened.scenes[0].voice?.spoken).toEqual(
        project.scenes[0].voice.spoken
    );
});

it('puts strange levels, looks and word times back in bounds', async () => {
    const project = {
        ...filmed(),
        music: { trackId: '../secret', name: 'x', duration: 1 },
        levels: { voice: 900, clip: 'loud' },
        captionStyle: { font: 'url(evil)', x: -4, y: 7, tilt: 360 },
    };
    project.scenes[0].voice = {
        key: 'media-1',
        duration: 3,
        spoken: { text: 'Two words', times: [[1, 2]] },
    };
    const file = await draftWith(project, { 'media-1': 'audio/mp4' });
    const opened = await openDraft(file, 'new');
    expect(opened.music).toBeUndefined();
    expect(opened.levels).toEqual({ voice: 2, clip: 1, music: 1 });
    expect(opened.captionStyle).toEqual({
        font: 'archivo',
        x: 0.2,
        y: 0.88,
        tilt: 15,
    });
    expect(opened.scenes[0].voice).toEqual({ key: 'new-2', duration: 3 });
});

it('takes effects along, and nothing made up', async () => {
    const project = filmed();
    project.isEffectMuted = true;
    project.scenes[0].cut = 'rip';
    project.scenes[0].effect = {
        id: 'star',
        points: [{ x: 0.2, y: 7 }],
        size: 99,
        text: 'Gary the very long inchworm',
    };
    Object.assign(project.scenes[1], { cut: 'nope', effect: { id: 'nope' } });
    const { scenes, isEffectMuted } = await openDraft(
        await packDraft(project),
        'new'
    );
    expect(isEffectMuted).toBe(true);
    expect(scenes[0].cut).toBe('rip');
    expect(scenes[0].effect).toEqual({
        id: 'star',
        points: [{ x: 0.2, y: 1 }],
        size: 2.5,
        text: 'Gary the very lo',
    });
    expect(scenes[1].cut).toBeUndefined();
    expect(scenes[1].effect).toBeUndefined();
});
