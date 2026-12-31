import type { SpokenWords } from '../model';
import { align, type Guesses } from './align';
import type { Used } from './messages';
import { BLANK, PIECE_NUMBERS } from './pieces';

/**
 * Below this, something else was said. In tests, recordings of other words
 * reached 0.24, and the right words 0.6, or less with a creek louder than them.
 */
const ENOUGH = 0.4;
/** Moments kept around the used part, as people trim tightly. */
const MARGIN = 0.3;

function part(guesses: Guesses, { start, end }: Used): [Guesses, number] {
    const { values, frames, pieces, step } = guesses;
    const from = Math.max(0, Math.floor((start - MARGIN) / step));
    const to = Math.min(frames, Math.ceil((end + MARGIN) / step));
    const count = Math.max(0, to - from);
    return [
        {
            ...guesses,
            values: values.subarray(from * pieces, (from + count) * pieces),
            frames: count,
        },
        from * step,
    ];
}

/** Where the words are said, if they are. */
export function match(
    text: string,
    guesses: Guesses,
    used: Used
): SpokenWords | undefined {
    const listen = (within: Used) => {
        const [some, begins] = part(guesses, within);
        if (!some.frames) return { heard: 0, times: [] };
        const { times, heard } = align(text, some, PIECE_NUMBERS, BLANK);
        const moved = times.map(([start, end]): [number, number] => [
            start + begins,
            end + begins,
        ]);
        return { heard, times: moved };
    };
    // A clip can hold several tries. The one in the video counts, unless the
    // words began before it.
    const inUsed = listen(used);
    const seconds = guesses.frames * guesses.step;
    const isWhole = used.start <= MARGIN && used.end >= seconds;
    const whole = isWhole ? inUsed : listen({ start: 0, end: seconds });
    const { heard, times } = whole.heard > inUsed.heard + 0.15 ? whole : inUsed;
    return heard >= ENOUGH
        ? { text, times: times.map(([a, b]) => [round(a), round(b)]) }
        : undefined;
}

const round = (seconds: number) => Math.round(seconds * 100) / 100;
