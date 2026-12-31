import type { Project } from '../model';
import { openVideo, seek } from './elements';
import { drawFrame } from './draw';
import { momentOf, Player } from './player';
import { renderSound, wakeSpeaker } from './sound';
import { loadMedia } from './storage';
import { testClip, testProject } from './testing';

jest.mock('./draw', () => ({
    loadDrawingParts: jest.fn().mockResolvedValue(undefined),
    drawFrame: jest.fn(),
}));
jest.mock('./elements', () => ({
    openVideo: jest.fn(),
    closeVideo: jest.fn(),
    seek: jest.fn(),
}));
jest.mock('./storage', () => ({ loadMedia: jest.fn() }));
jest.mock('./sound', () => ({
    renderSound: jest.fn(),
    setSession: jest.fn(),
    wakeSpeaker: jest.fn(),
}));

const sources: { buffer?: unknown; start: jest.Mock; stop: jest.Mock }[] = [];
const node = { connect: (to: unknown) => to, disconnect: jest.fn() };
const speaker = {
    currentTime: 0,
    createGain: () => ({
        ...node,
        gain: {
            value: 1,
            setValueAtTime: jest.fn(),
            linearRampToValueAtTime: jest.fn(),
            cancelScheduledValues: jest.fn(),
        },
    }),
    createBufferSource: () => {
        const source = { ...node, start: jest.fn(), stop: jest.fn() };
        sources.push(source);
        return source;
    },
};
const settle = (ms = 5) => new Promise((done) => setTimeout(done, ms));
const shownTimes = () => jest.mocked(drawFrame).mock.calls.map(([, , t]) => t);
const soughtTo = () => jest.mocked(seek).mock.calls.map(([, t]) => t);

let player: Player;
function open(project: Project, options = {}): Player {
    const canvas = document.createElement('canvas');
    canvas.getContext = jest.fn().mockReturnValue({});
    player = new Player(project, canvas, options);
    return player;
}
const twoClips = () =>
    testProject([
        { clip: testClip(), voice: { key: 'v', duration: 5 } },
        { clip: testClip({ key: 'b', start: 0 }) },
    ]);

beforeEach(() => {
    jest.clearAllMocks();
    sources.length = 0;
    HTMLMediaElement.prototype.pause = jest.fn();
    HTMLMediaElement.prototype.play = jest.fn().mockResolvedValue(undefined);
    jest.mocked(loadMedia).mockResolvedValue(new Blob());
    jest.mocked(seek).mockResolvedValue(undefined);
    jest.mocked(openVideo).mockImplementation(async () =>
        document.createElement('video')
    );
    jest.mocked(wakeSpeaker).mockReturnValue(
        speaker as unknown as AudioContext
    );
    jest.mocked(renderSound).mockImplementation(async (parts) => ({
        buffer: { parts } as unknown as AudioBuffer,
        missing: [],
    }));
});
afterEach(() => player?.destroy());

it('shows the exact picture of a moment, and plays on from there', async () => {
    const player = open(twoClips());
    await player.ready;
    player.seek(13);
    await settle();
    expect(player.time).toBe(13);
    expect(soughtTo().at(-1)).toBe(3);
    expect(shownTimes().at(-1)).toBe(13);
    await player.play();
    expect(sources).toHaveLength(1);
    expect(sources[0].start.mock.calls[0][1]).toBeCloseTo(13, 1);
});

it('skips the moments a finger passed while one was loading', async () => {
    const player = open(twoClips());
    await player.ready;
    jest.mocked(seek).mockClear();
    let arrive: () => void = () => undefined;
    jest.mocked(seek).mockImplementationOnce(
        () => new Promise((done) => (arrive = done))
    );
    [2, 3, 4, 5].forEach((t) => player.seek(t));
    await settle();
    arrive();
    await settle();
    expect(soughtTo()).toEqual([3, 6]);
});

it('stays inside the part it plays', async () => {
    const player = open(twoClips(), { from: 10, to: 20, at: 3 });
    await player.ready;
    expect(player.time).toBe(10);
    player.seek(2);
    expect(player.time).toBe(10);
    player.seek(90);
    await settle();
    expect(player.time).toBe(20);
    // Still the last picture of this scene, not the first of the next.
    expect(shownTimes().at(-1)).toBeLessThan(20);
    await player.play();
    expect(sources[0].start.mock.calls[0][1]).toBeCloseTo(0, 1);
});

it('begins at the moment it is given', async () => {
    const player = open(twoClips(), { at: 12 });
    await player.ready;
    expect(player.time).toBe(12);
    expect(shownTimes().at(-1)).toBe(12);
});

it('goes on playing from a new place with one sound', async () => {
    const player = open(twoClips());
    await player.play();
    player.seek(12);
    expect(sources).toHaveLength(2);
    expect(sources[0].stop).toHaveBeenCalled();
    expect(sources[1].start.mock.calls[0][1]).toBeCloseTo(12, 1);
    // Dragging on: silent until the finger rests.
    [13, 14, 15].forEach((t) => player.seek(t));
    expect(sources).toHaveLength(2);
    expect(sources[1].stop).toHaveBeenCalled();
    await settle(200);
    expect(sources).toHaveLength(3);
    expect(sources[2].start.mock.calls[0][1]).toBeCloseTo(15.1, 0);
});

describe('changing the levels', () => {
    const at = (voice: number) => ({
        ...twoClips(),
        levels: { voice, clip: 1, music: 1 },
    });
    const heard = (buffer: unknown) =>
        (buffer as { parts: { kind: string; level: number }[] }).parts.find(
            ({ kind }) => kind === 'voice'
        )?.level;

    it('goes over to the new sound while playing', async () => {
        const player = open(twoClips());
        await player.play();
        player.restyle(at(0.5));
        await settle();
        expect(sources).toHaveLength(2);
        expect(sources[0].stop).toHaveBeenCalled();
        expect(heard(sources[1].buffer)).toBe(0.5);
    });

    it('ends on the latest of quick changes, also while loading', async () => {
        const player = open(twoClips());
        player.restyle(at(0.2));
        player.restyle(at(0.4));
        await player.ready;
        player.restyle(at(0.6));
        player.restyle(at(0.8));
        await player.play();
        expect(heard(sources.at(-1)?.buffer)).toBe(0.8);
        expect(sources).toHaveLength(1);
    });
});

it('stays within a recording that is shorter than its scene', () => {
    const clip = testClip({ start: 1, duration: 4 });
    expect(momentOf(clip, 2, { duration: 4 })).toBe(3);
    expect(momentOf(clip, 9, { duration: 4 })).toBeCloseTo(3.95);
    expect(momentOf(clip, 9, { duration: Infinity })).toBeCloseTo(3.95);
});
