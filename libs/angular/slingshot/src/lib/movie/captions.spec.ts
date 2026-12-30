import { balanceLines, captionsFor, splitPhrases, wrapLines } from './captions';
import { testClip, testScene } from './testing';

const letters = (text: string) => text.length;

describe('splitPhrases', () => {
    it('splits at punctuation', () => {
        expect(
            splitPhrases(
                'Mud covers the eggs, and fish lose them. We can help.'
            )
        ).toEqual([
            'Mud covers the eggs,',
            'and fish lose them.',
            'We can help.',
        ]);
    });

    it('splits long phrases evenly', () => {
        expect(splitPhrases('one two three four five six seven eight')).toEqual(
            ['one two three four', 'five six seven eight']
        );
    });

    it('leaves numbers and names whole', () => {
        expect(splitPhrases('It is 1.5 miles, or 3,000 steps.')).toEqual([
            'It is 1.5 miles,',
            'or 3,000 steps.',
        ]);
    });

    it('does not leave a word alone', () => {
        expect(splitPhrases('So, we went there. Really.')).toEqual([
            'So, we went there. Really.',
        ]);
    });

    it('keeps every word, also in Spanish', () => {
        const say = '¿Qué pasa aquí? El agua está sucia; ¡podemos ayudar hoy!';
        expect(splitPhrases(say).join(' ')).toBe(say);
    });

    it('handles nothing', () => {
        expect(splitPhrases('  \n ')).toEqual([]);
    });
});

describe('captionsFor', () => {
    const say = 'Mud covers the eggs, and fish lose them.';

    it('covers the voice without gaps', () => {
        const captions = captionsFor(
            testScene({ say, voice: { key: 'v', duration: 5 } })
        );
        expect(captions[0].start).toBe(0);
        expect(captions[1].start).toBe(captions[0].end);
        expect(captions[1].end).toBeCloseTo(5);
    });

    it('stays inside the scene', () => {
        const scene = testScene({ say, voice: { key: 'v', duration: 50 } });
        expect(captionsFor(scene).at(-1)?.end).toBeCloseTo(10);
    });

    it('follows the clip when the student talks in it', () => {
        const clip = testClip({ duration: 5, start: 1 });
        const scene = testScene({ say, live: true, clip });
        expect(captionsFor(scene).at(-1)?.end).toBeCloseTo(4);
    });
});

describe('lines', () => {
    it('wraps, and keeps a word that is too long', () => {
        expect(wrapLines('a bb extraordinary c', 4, letters)).toEqual([
            'a bb',
            'extraordinary',
            'c',
        ]);
    });

    it('balances without adding lines', () => {
        expect(wrapLines('one two three four', 13, letters)).toEqual([
            'one two three',
            'four',
        ]);
        expect(balanceLines('one two three four', 13, letters)).toEqual([
            'one two',
            'three four',
        ]);
        expect(balanceLines('one two', 13, letters)).toEqual(['one two']);
    });
});
