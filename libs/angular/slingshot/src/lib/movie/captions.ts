import type { Scene, SpokenWords } from '../model';

const MAX_WORDS = 6;
/** Time a phrase needs beyond its letters, counted in letters. */
const PAUSE = 4;
/** Captions show a moment before their words are heard. */
const LEAD = 0.12;
/** After the last word, a caption stays this long. */
const LINGER = 0.8;
/** With less time than this in between, it stays until the next one. */
const SHORT_GAP = 0.7;
/** A pause this long ends a phrase, wherever it is. */
const REAL_PAUSE = 0.5;
/** Shorter than anyone can say or read a phrase: these words weren't said. */
const TOO_BRIEF = 0.25;

export interface Caption {
    text: string;
    /** Seconds since the scene began. */
    start: number;
    end: number;
}

function splitAtPauses(say: string): string[][] {
    const phrases: string[][] = [];
    let phrase: string[] = [];
    for (const word of say.split(/\s+/).filter(Boolean)) {
        phrase.push(word);
        if (/[.!?,;:…]["”’)]*$/.test(word)) {
            phrases.push(phrase);
            phrase = [];
        }
    }
    return phrase.length ? [...phrases, phrase] : phrases;
}

/** Puts a word standing alone together with its neighbor. */
function joinSingleWords(phrases: string[][]): string[][] {
    const joined: string[][] = [];
    for (const phrase of phrases) {
        const last = joined.at(-1);
        if (
            last &&
            (last.length === 1 || phrase.length === 1) &&
            last.length + phrase.length <= MAX_WORDS
        ) {
            last.push(...phrase);
        } else {
            joined.push([...phrase]);
        }
    }
    return joined;
}

/** Short phrases that end where a speaker would pause. */
export function splitPhrases(say: string): string[] {
    return joinSingleWords(splitAtPauses(say)).flatMap((words) => {
        const count = Math.ceil(words.length / MAX_WORDS);
        const edge = (part: number) =>
            Math.round((part * words.length) / count);
        return Array.from({ length: count }, (_, part) =>
            words.slice(edge(part), edge(part + 1)).join(' ')
        );
    });
}

export interface Speech {
    /** Where the recording is saved. */
    key: string;
    duration: number;
    /** Where the used part starts, in seconds. */
    start: number;
    spoken?: SpokenWords;
}

/** The recording in which a scene's words are said. */
export function speechOf({ live, clip, voice }: Scene): Speech | undefined {
    if (live && clip?.kind === 'video') return clip;
    return voice && { ...voice, start: 0 };
}

interface SpokenWord {
    text: string;
    start: number;
    end: number;
}

/** The words that are heard in the scene, or none when their times are out of date. */
function heardWords(scene: Scene): SpokenWord[] {
    const speech = speechOf(scene);
    const say = scene.say.trim();
    if (!say || speech?.spoken?.text !== say) return [];
    const { spoken, start: cut } = speech;
    const words = say.split(/\s+/);
    if (spoken.times.length !== words.length) return [];
    return words
        .map((text, i) => ({
            text,
            start: spoken.times[i][0] - cut,
            end: spoken.times[i][1] - cut,
        }))
        .filter(({ start, end }) => {
            const middle = (start + end) / 2;
            return middle >= 0 && middle < scene.seconds;
        });
}

/** Whether the captions follow the voice, and not only the length of the words. */
export const isLinedUp = (scene: Scene): boolean =>
    heardWords(scene).length > 0;

/** Words that belong to the next one, so a caption shouldn't end on them. */
const LEANING =
    /^(an?|the|this|these|those|my|our|your|his|her|its|their|of|to|in|on|at|by|for|from|with|and|or|but|if|we|they|i)$/i;
const LEANING_COST = 0.2;

/** Halves a long phrase, near its middle and where the speaker paused most. */
function splitLong(words: SpokenWord[]): SpokenWord[][] {
    if (words.length <= MAX_WORDS) return [words];
    const middle = words.length / 2;
    const score = (at: number) =>
        words[at].start -
        words[at - 1].end -
        Math.abs(at - middle) * 0.05 -
        (LEANING.test(words[at - 1].text) ? LEANING_COST : 0);
    let best = 2;
    for (let at = 3; at <= words.length - 2; at++) {
        if (score(at) > score(best)) best = at;
    }
    return [
        ...splitLong(words.slice(0, best)),
        ...splitLong(words.slice(best)),
    ];
}

function splitAtRealPauses(words: SpokenWord[]): SpokenWord[][] {
    const phrases: SpokenWord[][] = [];
    words.forEach((word, i) => {
        const isAfterPause = !i || word.start - words[i - 1].end >= REAL_PAUSE;
        if (isAfterPause) phrases.push([word]);
        else phrases[phrases.length - 1].push(word);
    });
    return phrases;
}

/** Shows each phrase while it is said. */
function captionsAtVoice(words: SpokenWord[], seconds: number): Caption[] {
    let used = 0;
    const phrases = joinSingleWords(
        splitAtPauses(words.map(({ text }) => text).join(' '))
    )
        .map(({ length }) => words.slice(used, (used += length)))
        .flatMap(splitAtRealPauses)
        .flatMap(splitLong);
    const startOf = ([first]: SpokenWord[]) => Math.max(0, first.start - LEAD);
    const nextStart = (list: SpokenWord[][], i: number) =>
        i + 1 < list.length ? startOf(list[i + 1]) : seconds;
    return phrases
        .filter((phrase, i) => {
            return nextStart(phrases, i) - startOf(phrase) >= TOO_BRIEF;
        })
        .map((phrase, i, shown) => {
            const next = nextStart(shown, i);
            const lastEnd = phrase[phrase.length - 1].end + LINGER;
            return {
                text: phrase.map(({ text }) => text).join(' '),
                start: startOf(phrase),
                end: next - lastEnd < SHORT_GAP ? next : lastEnd,
            };
        });
}

/** Spreads a scene's words over its voice, longer phrases for longer. */
function captionsByLength(scene: Scene): Caption[] {
    const phrases = splitPhrases(scene.say);
    const weights = phrases.map((phrase) => phrase.length + PAUSE);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const speech = speechOf(scene);
    const speaking = speech && speech.duration - speech.start;
    const span = Math.min(
        scene.seconds,
        Math.max(0, speaking || scene.seconds)
    );
    let used = 0;
    return phrases.map((text, i) => {
        const start = (used / total) * span;
        used += weights[i];
        return { text, start, end: (used / total) * span };
    });
}

/** When to show each phrase of a scene's words. */
export function captionsFor(scene: Scene): Caption[] {
    const words = heardWords(scene);
    return words.length
        ? captionsAtVoice(words, scene.seconds)
        : captionsByLength(scene);
}

/** Breaks text into lines no wider than `max`. */
export function wrapLines(
    text: string,
    max: number,
    measure: (text: string) => number
): string[] {
    const lines: string[] = [];
    let line = '';
    for (const word of text.split(/\s+/).filter(Boolean)) {
        const longer = line ? `${line} ${word}` : word;
        if (line && measure(longer) > max) {
            lines.push(line);
            line = word;
        } else {
            line = longer;
        }
    }
    return line ? [...lines, line] : lines;
}

/** The fewest lines that fit, each about as wide as the others. */
export function balanceLines(
    text: string,
    max: number,
    measure: (text: string) => number
): string[] {
    const count = wrapLines(text, max, measure).length;
    let [low, high] = [0, max];
    for (let step = 0; step < 8 && count > 1; step++) {
        const middle = (low + high) / 2;
        if (wrapLines(text, middle, measure).length > count) {
            low = middle;
        } else {
            high = middle;
        }
    }
    return wrapLines(text, high, measure);
}
