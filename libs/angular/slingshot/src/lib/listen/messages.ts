import type { SpokenWords } from '../model';

/** What the page asks its helper. The files come first, and only once. */
export type Request =
    | { type: 'open'; model: Blob; runtime: Blob }
    | { type: 'listen'; samples: Float32Array; say: string; used: Used };

/** The part of a recording that is in the video, in seconds. */
export interface Used {
    start: number;
    end: number;
}

export type Answer =
    | { type: 'open' }
    | { type: 'progress'; done: number }
    /** Undefined when it can't tell where the words are. */
    | { type: 'heard'; spoken?: SpokenWords }
    | { type: 'failed'; isDamaged: boolean };
