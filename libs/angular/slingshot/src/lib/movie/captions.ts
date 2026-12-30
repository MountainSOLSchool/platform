import type { Scene } from '../model';

const MAX_WORDS = 6;
/** Time a phrase needs beyond its letters, counted in letters. */
const PAUSE = 4;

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

function speakingSeconds(scene: Scene): number {
    if (scene.live && scene.clip?.kind === 'video') {
        return scene.clip.duration - scene.clip.start;
    }
    return scene.voice?.duration || scene.seconds;
}

/** Spreads a scene's words over its voice, longer phrases for longer. */
export function captionsFor(scene: Scene): Caption[] {
    const phrases = splitPhrases(scene.say);
    const weights = phrases.map((phrase) => phrase.length + PAUSE);
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    const span = Math.min(scene.seconds, Math.max(0, speakingSeconds(scene)));
    let used = 0;
    return phrases.map((text, i) => {
        const start = (used / total) * span;
        used += weights[i];
        return { text, start, end: (used / total) * span };
    });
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
