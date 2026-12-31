import { align, type Guesses } from './align';

const PIECES = ['▁mud', '▁co', 'v', 'ers', '▁the', '▁e', 'g', 's', '▁fish'];
const BLANK = PIECES.length;
const NUMBERS = new Map(PIECES.map((piece, number) => [piece, number]));

/** A model that is sure: one piece or a gap for each tenth of a second. */
function hear(sounds: string): Guesses {
    const heard = sounds.split(' ');
    const pieces = PIECES.length + 1;
    const values = new Float32Array(heard.length * pieces).fill(Math.log(1e-4));
    heard.forEach((piece, frame) => {
        const number = NUMBERS.get(piece) ?? BLANK;
        values[frame * pieces + number] = Math.log(0.99);
    });
    return { values, frames: heard.length, pieces, step: 0.1 };
}

const listen = (say: string, sounds: string) => {
    const { times, heard } = align(say, hear(sounds), NUMBERS, BLANK);
    return { heard, starts: times.map(([start]) => Number(start.toFixed(1))) };
};

it('finds when each word starts', () => {
    expect(
        listen(
            'Mud covers the eggs.',
            '. . ▁mud . ▁co v ers . . . ▁the ▁e g . g s .'
        )
    ).toEqual({ heard: 1, starts: [0.2, 0.4, 1, 1.1] });
});

it('hears a doubled letter only with a gap in it', () => {
    expect(listen('eggs', '▁e g . g s').heard).toBe(1);
    expect(listen('eggs', '▁e g g s .').heard).toBe(0);
});

it('goes on after words that are not in the script', () => {
    expect(
        listen('mud covers fish', '▁mud . ▁the ▁e . ▁the . ▁co v ers . ▁fish .')
    ).toEqual({ heard: 1, starts: [0, 0.7, 1.1] });
});

it('puts a word that is left out between its neighbors', () => {
    const { heard, starts } = listen(
        'mud covers the fish',
        '▁mud . . . . ▁the . ▁fish .'
    );
    expect(heard).toBeCloseTo(10 / 16);
    expect(starts[0]).toBe(0);
    expect(starts[1]).toBeGreaterThan(0);
    expect(starts[1]).toBeLessThanOrEqual(0.5);
    expect(starts.slice(2)).toEqual([0.5, 0.7]);
});

it('starts a misheard word where something was said', () => {
    const { starts } = listen(
        'mud hellbender fish',
        '▁mud . . . . . . ▁e v s . . ▁fish'
    );
    expect(starts).toEqual([0, 0.7, 1.2]);
});

it('gives a dash the time of the next word', () => {
    expect(listen('mud — fish', '▁mud . . . ▁fish').starts).toEqual([
        0, 0.4, 0.4,
    ]);
});

it('hears nothing in silence, and still gives times in order', () => {
    const { heard, starts } = listen('mud covers the eggs', '. . . . . . . .');
    expect(heard).toBe(0);
    expect(starts).toHaveLength(4);
    expect([...starts].sort((a, b) => a - b)).toEqual(starts);
});

it('handles sound that is too short for the words', () => {
    const { times } = align('mud covers the', hear('▁mud'), NUMBERS, BLANK);
    expect(times).toHaveLength(3);
    expect(times.flat().every(Number.isFinite)).toBe(true);
});
