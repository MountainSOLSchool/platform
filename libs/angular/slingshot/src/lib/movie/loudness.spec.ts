import { limitPeaks, measureLoudness, SAMPLE_RATE } from './loudness';

const tone = (seconds: number, size: number, hertz = 1000) =>
    Float32Array.from(
        { length: seconds * SAMPLE_RATE },
        (_, i) => size * Math.sin((2 * Math.PI * hertz * i) / SAMPLE_RATE)
    );

function join(...sounds: Float32Array[]): Float32Array {
    return Float32Array.from(sounds.flatMap((sound) => [...sound]));
}

describe('measureLoudness', () => {
    it('agrees with the standard: full scale at 1 kHz is -3.01', () => {
        expect(measureLoudness(tone(3, 1)).lufs).toBeCloseTo(-3.01, 1);
        expect(measureLoudness(tone(3, 0.1)).lufs).toBeCloseTo(-23.01, 1);
    });

    it('leaves out the pauses', () => {
        const talk = join(tone(2, 0.1), tone(4, 0.0005), tone(2, 0.1));
        expect(measureLoudness(talk).lufs).toBeGreaterThan(-24);
    });

    it('finds when something is heard above the background', () => {
        const talk = join(tone(1, 0.001), tone(2, 0.1), tone(1, 0.001));
        const { active, floor } = measureLoudness(talk);
        expect(active).toHaveLength(1);
        expect(active[0][0]).toBeCloseTo(1, 1);
        expect(active[0][1]).toBeCloseTo(3, 1);
        expect(floor).toBeCloseTo(-63, 0);
    });

    it('knows silence, also when there is hardly any of it', () => {
        const silence = { lufs: -Infinity, active: [] };
        expect(measureLoudness(new Float32Array(48000))).toMatchObject(silence);
        expect(measureLoudness(new Float32Array(10))).toMatchObject(silence);
    });
});

describe('limitPeaks', () => {
    const highest = (sound: Float32Array) =>
        sound.reduce((most, x) => Math.max(most, Math.abs(x)), 0);

    it('leaves nothing above the ceiling', () => {
        const sound = join(tone(0.5, 0.3), tone(0.5, 1.8), tone(1, 0.3));
        limitPeaks(sound, 0.8);
        expect(highest(sound)).toBeLessThan(0.8001);
        expect(highest(sound)).toBeGreaterThan(0.7);
        // Back to how it was, a while later.
        expect(highest(sound.slice(-10000))).toBeCloseTo(0.3, 2);
    });

    it('sees the peaks between two samples', () => {
        // A quarter of the sample rate, sampled beside its peaks.
        const sound = Float32Array.from({ length: 4800 }, (_, i) =>
            Math.sin((Math.PI / 2) * i + Math.PI / 4)
        );
        expect(highest(sound)).toBeCloseTo(0.71, 2);
        limitPeaks(sound, 0.8);
        expect(highest(sound.slice(100, -100))).toBeLessThan(0.6);
    });

    it('changes nothing that is quiet enough', () => {
        const sound = tone(0.2, 0.5);
        const before = sound.slice();
        limitPeaks(sound, 0.8);
        expect(sound).toEqual(before);
    });
});
