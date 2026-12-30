import type { Scene } from '../model';
import { planSound } from './mixing';
import { testClip, testProject } from './testing';

const voice = { key: 'voice', duration: 8 };

describe('planSound', () => {
    it('puts a clip quietly under a voice', () => {
        const parts = planSound(testProject([{ clip: testClip(), voice }]));
        expect(parts).toMatchObject([
            { key: 'clip', from: 1, at: 0, seconds: 10, volume: 0.15 },
            { key: 'voice', from: 0, at: 0, seconds: 8, volume: 1 },
        ]);
    });

    it('is louder without a voice, and loudest when the student talks', () => {
        const volume = (live: boolean) =>
            planSound(testProject([{ clip: testClip(), live }]))[0].volume;
        expect(volume(false)).toBe(0.6);
        expect(volume(true)).toBe(1);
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

    it('cuts to a part of the video and counts from there', () => {
        const project = testProject([
            { clip: testClip() },
            { seconds: 6, clip: testClip({ key: 'b' }) },
        ]);
        expect(planSound(project, 10, 16)).toMatchObject([
            { key: 'b', from: 1, at: 0, seconds: 6, volume: 0.6 },
        ]);
        expect(planSound(project, 4, 12)).toMatchObject([
            { key: 'clip', from: 5, at: 0, seconds: 6, volume: 0.6 },
            { key: 'b', from: 1, at: 6, seconds: 2, volume: 0.6 },
        ]);
    });
});
