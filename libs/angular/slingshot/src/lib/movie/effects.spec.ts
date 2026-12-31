import { CUTS, EFFECTS, newEffect } from '../content/effects';
import type { Project } from '../model';
import { MIN_SCENE_SECONDS } from '../state/project';
import { cutInto, drawCut } from './cuts';
import { effectSamples, effectSoundKey } from './effect-sounds';
import { drawEffect, jawAt, wordsOf } from './effects';
import { planSound } from './mixing';
import { testClip, testProject, testScene } from './testing';

/** Counts what is saved and restored, and takes any other call. */
function fakeContext() {
    const depth = { now: 0 };
    const gradient = { addColorStop: jest.fn() };
    const known: Record<string, unknown> = {
        canvas: { width: 1080, height: 1920 },
        measureText: () => ({ width: 100 }),
        createRadialGradient: () => gradient,
        save: () => depth.now++,
        restore: () => depth.now--,
    };
    const context = new Proxy(known, {
        get: (target, name: string) => (target[name] ??= jest.fn()),
    }) as unknown as CanvasRenderingContext2D;
    return { context, depth };
}

describe.each(EFFECTS)('the effect “$name”', ({ id, shownAt, cues }) => {
    it('always draws the picture and cleans up after itself', () => {
        const scene = testScene({ effect: newEffect(id), seconds: 6 });
        const project = testProject([scene]);
        for (let t = 0; t < 6; t += 0.1) {
            const { context, depth } = fakeContext();
            const picture = jest.fn();
            drawEffect(context, project, scene, t, picture);
            expect(picture).toHaveBeenCalled();
            expect(depth.now).toBe(0);
        }
    });

    it('fits in the shortest scene', () => {
        expect(shownAt).toBeLessThan(MIN_SCENE_SECONDS);
        cues.forEach(([at]) => expect(at).toBeLessThan(MIN_SCENE_SECONDS));
    });
});

describe.each(CUTS)('the change “$name”', ({ id, seconds }) => {
    it('goes from one picture to the other', () => {
        const drawn = (share: number) => {
            const { context, depth } = fakeContext();
            const [before, after] = [jest.fn(), jest.fn()];
            drawCut(context, id, share, before, after);
            expect(depth.now).toBe(0);
            return { before, after };
        };
        expect(drawn(0).before).toHaveBeenCalled();
        expect(drawn(0.999).after).toHaveBeenCalled();
        expect(seconds).toBeLessThan(MIN_SCENE_SECONDS);
    });
});

it('changes into the next scene, never into the first', () => {
    const project = testProject([{ cut: 'whip' }, {}]);
    expect(cutInto(project, 0)).toBeUndefined();
    expect(cutInto(project, 1)?.id).toBe('whip');
});

it('uses the student’s own words, or ours while there are none', () => {
    expect(wordsOf({ ...newEffect('star'), text: ' Gary ' })).toBe('Gary');
    expect(wordsOf(newEffect('star'))).toBe('The star');
});

describe('the talking mouth', () => {
    it('opens with each word and rests in between', () => {
        const scene = testScene({
            say: 'Hi creek',
            voice: {
                key: 'v',
                duration: 4,
                spoken: {
                    text: 'Hi creek',
                    times: [
                        [1, 1.4],
                        [2, 2.6],
                    ],
                },
            },
        });
        expect(jawAt(scene, 1.2)).toBeCloseTo(1);
        expect(jawAt(scene, 1.7)).toBe(0);
        expect(jawAt(scene, 2.3)).toBeGreaterThan(0.5);
    });

    it('moves for as long as the voice lasts when the words have no times', () => {
        const scene = testScene({ voice: { key: 'v', duration: 4 } });
        const opens = (from: number, to: number) =>
            Array.from({ length: 20 }, (_, k) =>
                jawAt(scene, from + ((to - from) * k) / 20)
            ).some((jaw) => jaw > 0.5);
        expect(opens(1, 3)).toBe(true);
        expect(opens(4, 9)).toBe(false);
    });
});

describe('the sounds', () => {
    const project: Project = testProject([
        { clip: testClip(), effect: newEffect('eyes'), cut: 'whip' },
        { clip: testClip(), cut: 'spin' },
    ]);
    const heard = (parts = planSound(project)) =>
        parts
            .filter(({ key }) => key.startsWith('effect:'))
            .map(({ key, at }) => [key, at]);

    it('come at the moment they are seen, and none after the last scene', () => {
        expect(heard()).toEqual([
            ['effect:pop', 0.5],
            ['effect:pop', 0.75],
            ['effect:whoosh', 10],
        ]);
    });

    it('leave out a change that began before the played part', () => {
        expect(heard(planSound(project, 10, 20))).toEqual([]);
    });

    it('can be turned off', () => {
        expect(heard(planSound({ ...project, isEffectMuted: true }))).toEqual(
            []
        );
    });

    it('can all be heard and never crackle', () => {
        const cues = [...EFFECTS, ...CUTS].flatMap(({ cues }) => cues);
        for (const [, sound] of cues) {
            const samples = effectSamples(effectSoundKey(sound)) ?? [];
            const peak = Math.max(...Array.from(samples, Math.abs));
            expect(peak).toBeGreaterThan(0.15);
            expect(peak).toBeLessThan(1.2);
        }
        expect(effectSamples('a-recording')).toBeUndefined();
    });
});
