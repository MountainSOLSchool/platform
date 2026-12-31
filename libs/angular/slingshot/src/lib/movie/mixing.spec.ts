import type { Music, Scene } from '../model';
import { type Loudness, measureLoudness, SAMPLE_RATE } from './loudness';
import {
    automaticGain,
    levelGain,
    mixSound,
    passesOf,
    planSound,
    type SoundPart,
    soundKinds,
} from './mixing';
import { testClip, testProject } from './testing';

const voice = { key: 'voice', duration: 8 };
const music: Music = { key: 'song', name: 'Song', duration: 61 };

describe('planSound', () => {
    it('puts a clip under a voice', () => {
        const parts = planSound(testProject([{ clip: testClip(), voice }]));
        expect(parts).toMatchObject([
            { kind: 'clip', key: 'clip', from: 1, at: 0, seconds: 10 },
            { kind: 'voice', key: 'voice', from: 0, at: 0, seconds: 8 },
        ]);
        expect(parts[0].under).toBeGreaterThan(0);
        expect(parts[1].under).toBeUndefined();
    });

    it('is loudest when the student talks in the clip', () => {
        const target = (live: boolean) =>
            planSound(testProject([{ clip: testClip(), live }]))[0].target;
        expect(target(true)).toBeGreaterThan(target(false));
    });

    it('leaves out an old voice when the student talks in the clip', () => {
        const parts = planSound(
            testProject([{ clip: testClip(), voice, live: true }])
        );
        expect(parts.map(({ key }) => key)).toEqual(['clip']);
    });

    it('keeps the voice over a photo', () => {
        const parts = planSound(
            testProject([
                { clip: { kind: 'photo', src: 'a.jpg' }, voice, live: true },
            ])
        );
        expect(parts.map(({ key }) => key)).toEqual(['voice']);
    });

    it('leaves out the sound of a clip they turned off', () => {
        const parts = planSound(
            testProject([{ clip: testClip(), voice, isClipMuted: true }])
        );
        expect(parts.map(({ key }) => key)).toEqual(['voice']);
    });

    it('needs voices and talking, but not the sound around a clip', () => {
        const needed = (scene: Partial<Scene>) =>
            planSound(testProject([scene])).map(({ isNeeded }) => isNeeded);
        expect(needed({ clip: testClip(), voice })).toEqual([false, true]);
        expect(needed({ clip: testClip(), live: true })).toEqual([true]);
        expect(needed({ clip: testClip() })).toEqual([false]);
    });

    it('ends with a clip that is shorter than its scene', () => {
        const clip = testClip({ duration: 4 });
        expect(planSound(testProject([{ clip }]))[0].seconds).toBe(3);
    });

    it('tells how long ago each sound began for a part of the video', () => {
        const project = testProject([
            { clip: testClip() },
            { seconds: 6, clip: testClip({ key: 'b' }) },
        ]);
        expect(planSound(project, 10, 16)).toMatchObject([
            { key: 'b', at: 0, seconds: 6 },
        ]);
        expect(planSound(project, 4, 12)).toMatchObject([
            { key: 'clip', at: -4, seconds: 10 },
            { key: 'b', at: 6, seconds: 6 },
        ]);
    });

    it('counts talking just before a scene, without needing it', () => {
        const project = testProject([
            { voice: { key: 'far', duration: 9 } },
            { voice: { key: 'near', duration: 9 } },
            { clip: testClip() },
        ]);
        expect(planSound(project, 20, 30)).toMatchObject([
            { key: 'near', at: -10, isNeeded: false },
            { key: 'clip', at: 0 },
        ]);
    });

    it('plays music from beginning to end, and on through a scene', () => {
        const project = { ...testProject([{ voice }, {}]), music };
        expect(planSound(project).at(-1)).toMatchObject({
            kind: 'music',
            at: 0,
            seconds: 23,
            isNeeded: true,
        });
        expect(planSound(project, 10, 20).at(-1)).toMatchObject({ at: -10 });
    });

    it('shows every change of the levels, and leaves out what is off', () => {
        const project = {
            ...testProject([{ clip: testClip(), voice }]),
            music,
        };
        const plan = (levels?: Partial<Record<string, number>>) =>
            planSound({
                ...project,
                levels: { voice: 1, clip: 1, music: 1, ...levels },
            });
        expect(plan()).toEqual(planSound(project));
        expect(plan({ clip: 0.9 })).not.toEqual(plan());
        expect(plan({ music: 0 }).map(({ kind }) => kind)).toEqual([
            'clip',
            'voice',
        ]);
        // With nobody to hear over it, music comes forward.
        const target = (levels?: { voice: number }) =>
            plan(levels).find(({ kind }) => kind === 'music')?.target ?? 0;
        expect(target({ voice: 0 })).toBeGreaterThan(target());
    });
});

it('knows which sliders have something to change', () => {
    expect(
        soundKinds(
            testProject([{ clip: testClip(), isClipMuted: true, voice }])
        )
    ).toEqual({ voice: true, clip: false, music: false });
});

describe('automaticGain', () => {
    const gain = (lufs: number, floor: number) =>
        automaticGain({ kind: 'voice', target: -15 }, { lufs, floor });

    it('brings quiet and loud voices to the same level', () => {
        expect(gain(-35, -70)).toBe(20);
        expect(gain(-10, -60)).toBe(-5);
    });

    it('holds back when that would mostly turn up noise', () => {
        expect(gain(-45, -46)).toBe(6);
        expect(gain(-45, -57)).toBeLessThan(15);
        expect(gain(-Infinity, -90)).toBe(0);
    });
});

it('goes evenly from silent to loud', () => {
    const at = (level: number) => levelGain({ kind: 'music', level });
    expect(at(0)).toBe(0);
    expect(at(1)).toBe(1);
    expect(at(0.5)).toBe(0.25);
    expect(at(2)).toBeCloseTo(3.98, 2);
});

describe('music that is too short', () => {
    const passes = (duration: number) =>
        passesOf({ kind: 'music', at: 0, seconds: 50, duration });

    it('starts again softly before it ends', () => {
        const all = passes(20);
        expect(all.map(({ at }) => at)).toEqual([0, 18.5, 37]);
        expect(all[1].fadeIn).toBe(all[0].fadeOut);
        expect(all[2].seconds).toBe(13);
    });

    it('plays once when it is only a few notes, or long enough', () => {
        expect(passes(5)).toHaveLength(1);
        expect(passes(50)).toHaveLength(1);
    });
});

describe('mixSound', () => {
    const tone = (seconds: number, size: number, hertz: number) =>
        Float32Array.from(
            { length: seconds * SAMPLE_RATE },
            (_, i) => size * Math.sin((2 * Math.PI * hertz * i) / SAMPLE_RATE)
        );
    const measured = (part: SoundPart, samples: Float32Array) => ({
        part,
        loudness: measureLoudness(samples),
        sound: { samples, begins: 0 },
    });
    const project = {
        ...testProject([
            { voice: { key: 'voice', duration: 4 } },
            { seconds: 7 },
        ]),
        music,
    };
    const song = tone(20, 0.3, 200);
    // With the short dips that speech has, or it would count as noise.
    const words = tone(4, 0.03, 1000).map((x, i) =>
        i % 24000 < 19200 ? x : 0
    );
    const mix = (from: number, to: number) =>
        mixSound(
            planSound(project, from, to).map((part) =>
                measured(part, part.kind === 'music' ? song : words)
            ),
            to - from
        );
    const lufs = (sound: Float32Array, from: number, to: number) =>
        measureLoudness(sound.slice(from * SAMPLE_RATE, to * SAMPLE_RATE)).lufs;

    it('turns up a quiet voice and lifts the music after it', () => {
        const sound = mix(0, 20);
        expect(lufs(sound, 1, 3)).toBeCloseTo(-15, 0);
        expect(lufs(sound, 7, 15)).toBeCloseTo(-21, 0);
    });

    it('keeps the music well under the voice', () => {
        const [, quiet] = planSound(project).map((part) => ({
            part,
            loudness: measureLoudness(
                part.kind === 'music' ? song : words
            ) as Loudness,
            sound:
                part.kind === 'music'
                    ? { samples: song, begins: 0 }
                    : undefined,
        }));
        const parts = planSound(project);
        const alone = mixSound(
            [{ part: parts[0], loudness: measureLoudness(words) }, quiet],
            20
        );
        expect(lufs(alone, 1, 3)).toBeCloseTo(-31, 0);
    });

    it('gives a scene the same sound as in the whole video', () => {
        const whole = mix(0, 20).slice(10 * SAMPLE_RATE, 17 * SAMPLE_RATE);
        const scene = mix(10, 17);
        let most = 0;
        scene.forEach(
            (x, i) => (most = Math.max(most, Math.abs(x - whole[i])))
        );
        expect(scene).toHaveLength(whole.length);
        expect(most).toBeLessThan(1e-3);
    });

    it('ends silent', () => {
        expect(lufs(mix(0, 20), 19.9, 20)).toBeLessThan(-45);
    });
});
