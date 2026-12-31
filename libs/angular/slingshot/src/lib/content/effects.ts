import type { CutId, EffectId, Place, SceneEffect } from '../model';

export type EffectSound =
    | 'boing'
    | 'creep'
    | 'ding'
    | 'down'
    | 'dun'
    | 'pop'
    | 'rip'
    | 'scratch'
    | 'thud'
    | 'tick'
    | 'up'
    | 'whoosh';

/** Seconds after the scene begins, and what is heard then. */
type Cue = [at: number, sound: EffectSound];

export interface EffectKind {
    id: EffectId;
    name: string;
    about: string;
    /** What can be moved in the picture, in order. */
    points: { name: string; place: Place }[];
    hasSize?: boolean;
    text?: { label: string; otherwise: string; longest: number };
    /** A moment at which it shows completely, in seconds. */
    shownAt: number;
    cues: Cue[];
}

export interface CutKind {
    id: CutId;
    name: string;
    about: string;
    seconds: number;
    cues: Cue[];
}

const EYES = [
    { name: 'Left eye', place: { x: 0.38, y: 0.42 } },
    { name: 'Right eye', place: { x: 0.62, y: 0.42 } },
];

/** Only the student's own picture and simple shapes, never illustrations. */
export const EFFECTS: EffectKind[] = [
    {
        id: 'eyes',
        name: 'Googly eyes',
        about: 'Put them on a dog, a tree or a handful of mud. It works best when the camera holds still.',
        points: EYES,
        hasSize: true,
        shownAt: 1.5,
        cues: [
            [0.5, 'pop'],
            [0.75, 'pop'],
        ],
    },
    {
        id: 'talk',
        name: 'Talking mouth',
        about: 'The jaw moves along with your voice, so anything can tell its own story.',
        points: [{ name: 'Mouth', place: { x: 0.5, y: 0.55 } }],
        hasSize: true,
        shownAt: 0.8,
        cues: [],
    },
    {
        id: 'face',
        name: 'Doodle face',
        about: 'A wobbly drawn face, with an arm that waves hello.',
        points: EYES,
        shownAt: 2,
        cues: [
            [0.4, 'pop'],
            [0.8, 'pop'],
            [1.2, 'pop'],
        ],
    },
    {
        id: 'zoom',
        name: 'Dun dun DUN',
        about: 'Three hard zooms. Say something shocking right after.',
        points: [{ name: 'Where it zooms in', place: { x: 0.5, y: 0.45 } }],
        shownAt: 2,
        cues: [
            [0.6, 'dun'],
            [1.1, 'dun'],
            [1.6, 'dun'],
        ],
    },
    {
        id: 'star',
        name: 'Meet the star',
        about: 'A big name card, like the start of a movie. Any bug can be famous.',
        points: [{ name: 'The star', place: { x: 0.5, y: 0.45 } }],
        text: { label: 'Name', otherwise: 'The star', longest: 16 },
        shownAt: 1.6,
        cues: [[0.6, 'thud']],
    },
    {
        id: 'wait',
        name: 'Wait, what?',
        about: 'A record scratch, and the color drops out while your words show.',
        points: [],
        text: { label: 'Words', otherwise: 'Wait, what?', longest: 22 },
        shownAt: 1.6,
        cues: [[0.8, 'scratch']],
    },
    {
        id: 'find',
        name: 'Look closer',
        about: 'A magnifying glass searches the picture until it finds what you point at.',
        points: [{ name: 'What it finds', place: { x: 0.5, y: 0.5 } }],
        shownAt: 2.7,
        cues: [
            [0.2, 'creep'],
            [2.3, 'ding'],
        ],
    },
    {
        id: 'dance',
        name: 'Boogie',
        about: 'The whole picture squashes and stretches. Good for good news.',
        points: [],
        shownAt: 0.55,
        cues: [
            [0.4, 'boing'],
            [1, 'boing'],
            [1.6, 'boing'],
        ],
    },
];

/** They show over the start of the next scene, so the video gets no longer. */
export const CUTS: CutKind[] = [
    {
        id: 'whip',
        name: 'Whip pan',
        about: 'The camera snaps sideways and lands somewhere new.',
        seconds: 0.5,
        cues: [[0, 'whoosh']],
    },
    {
        id: 'thru',
        name: 'Zoom through',
        about: 'Dives into the picture and comes out in the next one.',
        seconds: 0.6,
        cues: [[0, 'whoosh']],
    },
    {
        id: 'spin',
        name: 'Spin',
        about: 'One quick turn and the scene has changed.',
        seconds: 0.65,
        cues: [[0, 'whoosh']],
    },
    {
        id: 'blink',
        name: 'Blink',
        about: 'Closes like an eye and opens somewhere else.',
        seconds: 0.6,
        cues: [
            [0.05, 'pop'],
            [0.38, 'pop'],
        ],
    },
    {
        id: 'iris',
        name: 'Old cartoon circle',
        about: 'A circle closes, waits a beat and opens again.',
        seconds: 1.1,
        cues: [
            [0, 'down'],
            [0.65, 'up'],
        ],
    },
    {
        id: 'rip',
        name: 'Paper rip',
        about: 'Tears the old picture in half. Good for “it doesn’t have to be this way.”',
        seconds: 0.9,
        cues: [[0, 'rip']],
    },
    {
        id: 'drop',
        name: 'Falls off the wall',
        about: 'One corner slips, it hangs for a moment, then it drops.',
        seconds: 1.3,
        cues: [
            [0, 'pop'],
            [1.15, 'thud'],
        ],
    },
    {
        id: 'strips',
        name: 'Falling strips',
        about: 'Slices the picture up and lets the slices fall one by one.',
        seconds: 0.9,
        cues: [0, 0.08, 0.16, 0.24, 0.32, 0.4].map((at): Cue => [at, 'tick']),
    },
];

export const SIZES = { least: 0.4, most: 2.5 };

export function effectKindOf(id: unknown): EffectKind | undefined {
    return EFFECTS.find((kind) => kind.id === id);
}

export function cutKindOf(id: unknown): CutKind | undefined {
    return CUTS.find((kind) => kind.id === id);
}

export function newEffect(id: EffectId): SceneEffect {
    return { id, points: firstPlaces(id), size: 1 };
}

export function firstPlaces(id: EffectId): Place[] {
    return effectKindOf(id)?.points.map(({ place }) => place) ?? [];
}
