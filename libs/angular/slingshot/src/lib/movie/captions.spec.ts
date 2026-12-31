import type { Scene, SpokenWords } from '../model';
import {
    balanceLines,
    captionsFor,
    isLinedUp,
    splitPhrases,
    wrapLines,
} from './captions';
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

describe('captions that follow the voice', () => {
    const say = 'Mud covers the eggs, and fish lose them. We can help.';
    const words = say.split(' ');
    /** Each word takes `pace` seconds. `pauses` come before the word they name. */
    const spokenWith = (
        pauses: Record<string, number> = {},
        text = say,
        pace = 0.4
    ): SpokenWords => {
        let at = 0;
        return {
            text,
            times: text.split(' ').map((word) => {
                at += pauses[word] ?? 0;
                return [at, (at += pace)];
            }),
        };
    };
    const voiced = (spoken: SpokenWords, changes: Partial<Scene> = {}) =>
        testScene({
            say: spoken.text,
            voice: { key: 'v', duration: 12, spoken },
            ...changes,
        });

    it('keeps small words with the word they belong to', () => {
        const trail = 'This is our trail after it rains.';
        const captions = captionsFor(voiced(spokenWith({}, trail)));
        expect(captions.map(({ text }) => text)).toEqual([
            'This is our trail',
            'after it rains.',
        ]);
    });

    it('shows each phrase just before its first word', () => {
        const captions = captionsFor(voiced(spokenWith({ We: 2 })));
        expect(captions.map(({ text }) => text)).toEqual([
            'Mud covers the eggs,',
            'and fish lose them.',
            'We can help.',
        ]);
        expect(captions[0].start).toBe(0);
        expect(captions[1].start).toBeCloseTo(1.48);
        expect(captions[0].end).toBe(captions[1].start);
        expect(captions[2].start).toBeCloseTo(5.08);
    });

    it('takes a caption away in a long pause, and keeps it in a short one', () => {
        const long = captionsFor(voiced(spokenWith({ We: 2 })));
        expect(long[1].end).toBeCloseTo(4);
        const short = captionsFor(voiced(spokenWith({ We: 1 })));
        expect(short[1].end).toBe(short[2].start);
    });

    it('stays inside the scene', () => {
        const captions = captionsFor(
            voiced(spokenWith({ We: 2 }), { seconds: 5 })
        );
        expect(captions).toHaveLength(2);
        const cut = captionsFor(voiced(spokenWith(), { seconds: 2 }));
        expect(cut.at(-1)?.end).toBe(2);
    });

    it('spreads the words again once the script differs', () => {
        const scene = voiced(spokenWith({ We: 2 }), { say: 'Mud is bad.' });
        expect(isLinedUp(scene)).toBe(false);
        expect(captionsFor(scene)).toEqual([
            { text: 'Mud is bad.', start: 0, end: 10 },
        ]);
    });

    it('ignores spaces around the script', () => {
        const scene = voiced(spokenWith(), { say: `  ${say}\n` });
        expect(isLinedUp(scene)).toBe(true);
    });

    it('counts from the start of a trimmed clip', () => {
        const clip = testClip({ start: 1.6, spoken: spokenWith() });
        const scene = testScene({ say, live: true, clip });
        const captions = captionsFor(scene);
        expect(captions[0]).toMatchObject({
            text: 'and fish lose them.',
            start: 0,
        });
        expect(captions[1].start).toBeCloseTo(1.48);
    });

    it('spreads the words when none are in the used part', () => {
        const clip = testClip({ start: 11, spoken: spokenWith() });
        const scene = testScene({ say, live: true, clip });
        expect(isLinedUp(scene)).toBe(false);
        expect(captionsFor(scene)).toHaveLength(3);
    });

    it('splits at a real pause, also without punctuation', () => {
        const text = 'we came back here again and the water was clean';
        const captions = captionsFor(
            voiced(spokenWith({ again: 1 }, text), { say: text })
        );
        expect(captions[0].text).toBe('we came back here');
        expect(captions.map((caption) => caption.text).join(' ')).toBe(text);
    });

    it('never shows words that had no time to be said', () => {
        const spoken = spokenWith();
        for (let i = 4; i < 8; i++) spoken.times[i] = [1.6, 1.6];
        for (let i = 8; i < words.length; i++) {
            spoken.times[i] = spoken.times[i].map((time) => time - 1.6) as [
                number,
                number,
            ];
        }
        const captions = captionsFor(voiced(spoken));
        expect(captions.map(({ text }) => text)).toEqual([
            'Mud covers the eggs,',
            'We can help.',
        ]);
        expect(captions[0].end).toBe(captions[1].start);
    });
});
