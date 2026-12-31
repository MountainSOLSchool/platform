import { type SpokenForms, spokenForms } from './spoken-form';

/** The model's guesses: for each moment, how likely each piece of a word is. */
export interface Guesses {
    /** Natural logarithms, `pieces` values for each frame. */
    values: Float32Array;
    frames: number;
    pieces: number;
    /** Seconds from one frame to the next. */
    step: number;
}

export interface Alignment {
    /** Start and end of each word in seconds, also for those that weren't heard. */
    times: [number, number][];
    /** How much of the text was heard, 0 to 1. */
    heard: number;
}

/** Cost for each moment in which something else than the script is said. */
const OTHER = 3;
/** Cost of leaving out a word, and more for a long one. */
const SKIP = 6;
const SKIP_LETTER = 2;
/** A piece of a word that is this unlikely was only put there to fit. */
const LIKELY = Math.log(0.002);
/** Pieces are guessed as a word begins, so its end is a little later. */
const TAIL = 0.24;
const LETTER_SECONDS = 0.065;
const NONE = 0xffff;

interface Piece {
    /** Its number in the model, or the blank or `OTHER_LABEL`. */
    label: number;
    from: number;
    to: number;
    word: number;
}

const OTHER_LABEL = -1;

interface Net {
    states: Piece[];
    /** Where each word begins. The last one is where the text ends. */
    joints: number[];
    skips: number[];
    nodes: number;
}

/**
 * All the ways to spell the text with the model's pieces, as a net. Between
 * words anything can be said, and a word can be left out.
 */
function weave(
    forms: (SpokenForms | undefined)[],
    pieces: Map<string, number>,
    blank: number
): Net {
    const longest = Math.max(...[...pieces.keys()].map(({ length }) => length));
    const states: Piece[] = [];
    const joints = [0];
    const skips: number[] = [];
    let nodes = 1;
    const wait = (node: number, label: number, word: number) =>
        states.push({ label, from: node, to: node, word });
    forms.forEach((ways, word) => {
        wait(joints[word], blank, -1);
        wait(joints[word], OTHER_LABEL, -1);
        const end = nodes++;
        for (const way of ways ?? []) {
            const text = way.map((part) => `▁${part}`).join('');
            const inner = Array.from({ length: text.length - 1 }, () => {
                wait(nodes, blank, word);
                return nodes++;
            });
            const at = [joints[word], ...inner, end];
            for (let i = 0; i < text.length; i++) {
                for (let n = 1; n <= longest && i + n <= text.length; n++) {
                    const label = pieces.get(text.slice(i, i + n));
                    if (label === undefined) continue;
                    states.push({ label, from: at[i], to: at[i + n], word });
                }
            }
        }
        joints.push(end);
        const letters = ways?.[0].join('').length ?? 0;
        skips.push(ways ? SKIP + SKIP_LETTER * letters : 0);
    });
    const last = joints[joints.length - 1];
    wait(last, blank, -1);
    wait(last, OTHER_LABEL, -1);
    return { states, joints, skips, nodes };
}

/** The most likely way through the net, as a state for each frame. */
function findPath(net: Net, guesses: Guesses): Uint16Array {
    const { states, joints, skips, nodes } = net;
    const { values, frames, pieces } = guesses;
    const count = states.length;
    const from = Uint16Array.from(states, (state) => state.from);
    const to = Uint16Array.from(states, (state) => state.to);
    const labels = Int16Array.from(states, ({ label }) => label);
    const before = new Uint16Array(frames * count);
    let scores = new Float32Array(count).fill(-Infinity);
    let next = new Float32Array(count);
    // The best two ways to each node that end in different pieces: the same
    // piece twice in a row is only heard as two with a gap between them.
    const best = new Float32Array(nodes);
    const bestBy = new Uint16Array(nodes);
    const second = new Float32Array(nodes);
    const secondBy = new Uint16Array(nodes);
    const skipWords = () => {
        for (let word = 0; word < skips.length; word++) {
            const score = best[joints[word]] - skips[word];
            const end = joints[word + 1];
            if (score > best[end]) {
                second[end] = best[end];
                secondBy[end] = bestBy[end];
                best[end] = score;
                bestBy[end] = bestBy[joints[word]];
            }
        }
    };
    best.fill(-Infinity);
    second.fill(-Infinity);
    bestBy.fill(NONE);
    best[0] = 0;
    for (let frame = 0; frame < frames; frame++) {
        if (frame) {
            best.fill(-Infinity);
            second.fill(-Infinity);
            for (let state = 0; state < count; state++) {
                const node = to[state];
                const score = scores[state];
                if (score > best[node]) {
                    if (
                        bestBy[node] !== NONE &&
                        labels[bestBy[node]] !== labels[state]
                    ) {
                        second[node] = best[node];
                        secondBy[node] = bestBy[node];
                    }
                    best[node] = score;
                    bestBy[node] = state;
                } else if (
                    score > second[node] &&
                    labels[bestBy[node]] !== labels[state]
                ) {
                    second[node] = score;
                    secondBy[node] = state;
                }
            }
        }
        skipWords();
        const row = frame * pieces;
        const rowBefore = frame * count;
        for (let state = 0; state < count; state++) {
            const node = from[state];
            const label = labels[state];
            let score = best[node];
            let by = bestBy[node];
            if (to[state] !== node) {
                if (by !== NONE && by !== state && labels[by] === label) {
                    score = second[node];
                    by = secondBy[node];
                }
                if (frame && scores[state] > score) {
                    score = scores[state];
                    by = state;
                }
            }
            next[state] =
                score + (label === OTHER_LABEL ? -OTHER : values[row + label]);
            before[rowBefore + state] = by;
        }
        [scores, next] = [next, scores];
    }
    best.fill(-Infinity);
    for (let state = 0; state < count; state++) {
        if (scores[state] > best[to[state]]) {
            best[to[state]] = scores[state];
            bestBy[to[state]] = state;
        }
    }
    skipWords();
    const path = new Uint16Array(frames);
    let state = bestBy[joints[joints.length - 1]];
    for (let frame = frames - 1; frame >= 0; frame--) {
        path[frame] = state;
        state = before[frame * count + state];
    }
    return path;
}

interface Heard {
    first: number;
    last: number;
}

/** The frames in which each word is heard, if it is. */
function readPath(
    path: Uint16Array,
    { states }: Net,
    { values, pieces }: Guesses,
    count: number
): (Heard | undefined)[] {
    const words = Array.from({ length: count }, () => ({
        first: -1,
        last: -1,
        sum: 0,
        pieces: 0,
    }));
    let best = 0;
    path.forEach((state, frame) => {
        const { label, from, to, word } = states[state];
        if (from === to) return;
        const found = words[word];
        const score = values[frame * pieces + label];
        if (frame && path[frame - 1] === state) {
            found.sum += Math.max(0, score - best);
            best = Math.max(best, score);
        } else {
            best = score;
            found.sum += score;
            found.pieces++;
        }
        if (found.first < 0) found.first = frame;
        found.last = frame;
    });
    return words.map(({ first, last, sum, pieces }) =>
        pieces && sum / pieces > LIKELY ? { first, last } : undefined
    );
}

/** Words not heard share the time in between, longer ones getting more. */
function fillIn(
    heard: (Heard | undefined)[],
    letters: number[],
    guesses: Guesses,
    blank: number
): [number, number][] {
    const { values, frames, pieces, step } = guesses;
    const isSpeech = (frame: number) =>
        values[frame * pieces + blank] < Math.log(0.5);
    const times: [number, number][] = [];
    for (let word = 0; word < heard.length;) {
        const found = heard[word];
        if (found) {
            const after = heard.slice(word + 1).find(Boolean);
            const end = Math.max(
                found.last * step + TAIL,
                found.first * step + letters[word] * LETTER_SECONDS
            );
            const limit = after ? after.first : frames;
            times.push([
                found.first * step,
                Math.max((found.last + 1) * step, Math.min(end, limit * step)),
            ]);
            word++;
            continue;
        }
        let until = word;
        while (until < heard.length && !heard[until]) until++;
        const low = (heard[word - 1]?.last ?? -1) + 1;
        const high = heard[until]?.first ?? frames;
        // Someone said something here: probably these words, said differently.
        let from = low;
        while (from < high && !isSpeech(from)) from++;
        const isSaid = from < high;
        const total = letters
            .slice(word, until)
            .reduce((sum, count) => sum + count, 0);
        let start = isSaid ? from * step : (times[word - 1]?.[1] ?? 0);
        const pace = Math.min(
            LETTER_SECONDS,
            Math.max(0, high * step - start) / total
        );
        for (; word < until; word++) {
            const end = start + letters[word] * pace;
            times.push([start, end]);
            start = end;
        }
    }
    // A dash isn't said, so it goes with the word after it.
    for (let word = times.length - 2; word >= 0; word--) {
        if (letters[word] === 1)
            times[word] = [times[word + 1][0], times[word + 1][0]];
    }
    return times;
}

/** Finds when each word of a known text is said. */
export function align(
    say: string,
    guesses: Guesses,
    pieces: Map<string, number>,
    blank: number
): Alignment {
    const words = say.split(/\s+/).filter(Boolean);
    const forms = words.map(spokenForms);
    const net = weave(forms, pieces, blank);
    const path = findPath(net, guesses);
    const heard = readPath(path, net, guesses, words.length);
    const letters = forms.map((ways) => ways?.[0].join('').length ?? 0);
    const total = letters.reduce((sum, count) => sum + count, 0);
    const found = letters.reduce(
        (sum, count, word) => sum + (heard[word] ? count : 0),
        0
    );
    return {
        times: fillIn(
            heard,
            letters.map((count) => count + 1),
            guesses,
            blank
        ),
        heard: total ? found / total : 0,
    };
}
