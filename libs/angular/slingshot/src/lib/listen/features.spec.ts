import { BANDS, featuresOf, melBands, SAMPLE_RATE } from './features';

/** Some of them: the band, its first bin and its weights. */
const KNOWN: [number, number, number[]][] = [
    [0, 1, [0.0225346, 0.0086377]],
    [20, 24, [0.0037611, 0.0262957, 0.0048766]],
    [79, 238, [0.0003376, 0.0007019, 0.0010662, 0.0014306]],
];

it('has a frame every hundredth of a second', () => {
    expect(featuresOf(new Float32Array(SAMPLE_RATE)).frames).toBe(101);
});

it('uses the bands the model was trained with', () => {
    // From the filters inside NVIDIA's own model file.
    const bands = melBands();
    expect(bands).toHaveLength(BANDS);
    KNOWN.forEach(([band, first, weights]) => {
        expect(bands[band].first).toBe(first);
        weights.forEach((weight, i) =>
            expect(bands[band].weights[i]).toBeCloseTo(weight, 5)
        );
    });
});

it('makes a quiet recording look like a loud one', () => {
    const noise = Float32Array.from({ length: 8000 }, (_, i) =>
        Math.sin(i * i)
    );
    const loud = featuresOf(noise).values;
    const quiet = featuresOf(noise.map((value) => value / 5)).values;
    quiet.forEach((value, i) => expect(value).toBeCloseTo(loud[i], 1));
});

it('copes with next to no sound', () => {
    for (const length of [0, 1, 100]) {
        const { values, frames } = featuresOf(new Float32Array(length));
        expect(frames).toBe(1);
        expect(values.every(Number.isFinite)).toBe(true);
    }
});
