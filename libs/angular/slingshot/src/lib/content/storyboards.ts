export type FigureName =
    | 'hill'
    | 'creek'
    | 'person'
    | 'face'
    | 'words'
    | 'question'
    | 'heart'
    | 'bottle'
    | 'fish'
    | 'litter'
    | 'trees'
    | 'hands'
    | 'sprout'
    | 'number';

/** A drawing in a frame of 60 by 80, moved and sized. */
export interface Figure {
    name: FigureName;
    x?: number;
    y?: number;
    size?: number;
    color?: string;
    text?: string;
}

const GOLD = '#f6c445';
const ORANGE = '#ee9a6b';
const BLUE = '#1f6891';

const hill: Figure = { name: 'hill' };
const creek: Figure = { name: 'creek' };
const person = (x = 30, y = 58, size = 1, color = GOLD): Figure => ({
    name: 'person',
    x,
    y,
    size,
    color,
});
const says = (name: 'words' | 'question' | 'heart', x: number, y: number) => ({
    name,
    x,
    y,
});
const hands: Figure = { name: 'hands', x: 30, y: 64 };
const step = (text: string, size: number): Figure[] => [
    hill,
    { name: 'sprout', x: 30, y: 58, size },
    hands,
    { name: 'number', x: 13, y: 13, text },
];
const askViewers: Figure[] = [hill, person(24, 62), says('words', 41, 20)];

/** From a topic to a story: learn about it, find it nearby, tell it. */
export const FIRST_STEPS: Record<'learn' | 'find' | 'tell', Figure[]> = {
    learn: [
        hill,
        person(14, 66, 1, ORANGE),
        person(46, 66),
        says('words', 24, 18),
    ],
    find: [
        hill,
        { name: 'trees', x: 44, y: 44, size: 0.9 },
        person(20, 64),
        says('question', 38, 16),
    ],
    tell: askViewers,
};

/** What happens in each scene of a layout, by the layout's id. */
export const STORYBOARDS: Record<string, Figure[][]> = {
    fix: [
        [hill, { name: 'trees', x: 30, y: 46 }],
        [
            hill,
            { name: 'litter', x: 20, y: 62, size: 1.3 },
            { name: 'bottle', x: 42, y: 56, size: 1.1 },
        ],
        [hill, person(24, 62), says('heart', 43, 20)],
        [hill, { name: 'sprout', x: 30, y: 58, size: 1.2 }, hands],
        askViewers,
    ],
    follow: [
        [{ name: 'bottle', x: 30, y: 42, size: 2.3 }],
        [creek, { name: 'bottle', x: 30, y: 46, size: 0.9 }],
        [
            creek,
            { name: 'fish', x: 27, y: 62, size: 1.2 },
            { name: 'bottle', x: 42, y: 44, size: 1.1 },
        ],
        [creek, { name: 'bottle', x: 30, y: 44, size: 1.4 }, hands],
        askViewers,
    ],
    before: [
        [
            hill,
            { name: 'litter', x: 16, y: 60 },
            { name: 'litter', x: 42, y: 66, size: 1.2 },
        ],
        [hill, person(24, 62), says('heart', 43, 20)],
        [hill, { name: 'sprout', x: 30, y: 58, size: 1 }, hands],
        [
            hill,
            { name: 'trees', x: 30, y: 46 },
            { name: 'sprout', x: 14, y: 70, size: 0.8 },
            { name: 'sprout', x: 44, y: 72, size: 0.9 },
        ],
        askViewers,
    ],
    ask: [
        [hill, person(24, 62), says('question', 42, 20)],
        [
            hill,
            person(8, 70, 1.2, BLUE),
            person(40, 62, 1, ORANGE),
            says('words', 24, 18),
        ],
        [
            hill,
            person(52, 70, 1.2, BLUE),
            person(20, 62, 1, GOLD),
            says('words', 40, 18),
        ],
        [hill, { name: 'sprout', x: 30, y: 58, size: 1.2 }, hands],
        askViewers,
    ],
    how: [
        [hill, person(24, 62), { name: 'sprout', x: 48, y: 68, size: 0.9 }],
        step('1', 0.5),
        step('2', 0.9),
        step('3', 1.2),
        [hill, person(18, 64, 0.8), person(42, 62, 0.9, ORANGE)],
    ],
    talk: [
        [hill, person(30, 64, 0.8), says('words', 45, 20)],
        [
            hill,
            { name: 'litter', x: 48, y: 60 },
            person(22, 64, 1.1),
            says('words', 42, 18),
        ],
        [{ name: 'face', x: 30, y: 46 }, says('words', 46, 13)],
        [hill, person(24, 62), says('words', 42, 20)],
    ],
};
