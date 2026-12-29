import type { UnitSummary } from '@sol/ts/firebase/api-types';
import {
    reasonToTeach,
    repliesTo,
    semesterName,
    unitsToAsk,
} from './ask-teachers';

const unit = (id: string, isRepeatable = false): [string, UnitSummary] => [
    id,
    {
        id,
        name: `Unit ${id}`,
        description: '',
        category: '',
        isRepeatable,
        prereqUnitIds: [],
    },
];
const path = (
    id: string,
    unitIds: Array<string>,
    electives: Array<{ name: string; unitIds: Array<string> }> = []
) => ({ id, name: id, description: '', unitIds, electives });

const long = ['a', 'b', 'c', 'd', 'e', 'f'];
const curriculum = {
    paths: [
        path(
            'Scout',
            ['fire', 'knots'],
            [
                { name: 'Food', unitIds: ['fish', 'jam'] },
                { name: 'Give Back', unitIds: ['video'] },
            ]
        ),
        path('Steward', ['knots', 'soil']),
        path('Long', long),
    ],
    units: Object.fromEntries([
        ...['fire', 'knots', 'fish', 'jam', 'soil', 'hunting', ...long].map(
            (id) => unit(id)
        ),
        unit('video', true),
    ]),
};
const ask = (
    students: Array<Array<string>>,
    plannedIds: Array<string> = [],
    askedIds: Array<string> = []
) =>
    unitsToAsk({
        curriculum,
        students: students.map((learned) => new Set(learned)),
        plannedIds,
        askedIds,
    });

describe('unitsToAsk', () => {
    it('counts each student once, on the paths they have started', () => {
        // One student needs knots for both of their paths.
        const { others } = ask([['fire', 'soil']]);
        expect(
            others.map(({ unitId, helps, close }) => [unitId, helps, close])
        ).toEqual([
            ['fish', 1, 1],
            ['jam', 1, 1],
            ['knots', 1, 1],
        ]);
    });

    it('lists what would help students finish first', () => {
        const { others } = ask([['a'], ['a'], ['soil']]);
        expect(others.map(({ unitId }) => unitId)).toEqual([
            'knots',
            ...long.slice(1),
        ]);
        expect(others[1]).toMatchObject({ helps: 2, close: 0 });
    });

    it('keeps a planned unit apart, even one on no path', () => {
        const { planned, others } = ask([['soil']], ['hunting', 'knots']);
        expect(planned.map(({ unitId }) => unitId)).toEqual([
            'knots',
            'hunting',
        ]);
        expect(others).toEqual([]);
    });

    it('still lists a unit teachers were asked about, once nobody needs it', () => {
        expect(ask([], [], ['fire', 'gone']).others).toEqual([
            { unitId: 'fire', name: 'Unit fire', helps: 0, close: 0 },
        ]);
    });
});

describe('reasonToTeach', () => {
    it.each([
        [0, 0, ''],
        [1, 0, 'It helps 1 student.'],
        [1, 1, 'It helps 1 student, who is close to graduating.'],
        [3, 0, 'It helps 3 students.'],
        [3, 1, 'It helps 3 students, and 1 of them is close to graduating.'],
        [9, 4, 'It helps 9 students, and 4 of them are close to graduating.'],
        [2, 2, 'It helps 2 students, both close to graduating.'],
        [3, 3, 'It helps 3 students, all close to graduating.'],
    ])('%i helped, %i close', (helps, close, words) => {
        expect(reasonToTeach({ helps, close })).toBe(words);
    });
});

it('says who would teach a unit', () => {
    const teacher = (firstName: string, reply?: 'yes' | 'maybe' | 'no') => ({
        id: firstName,
        firstName,
        lastName: '',
        linkId: '',
        ...(reply && {
            answer: { replies: { fire: reply }, days: [], idea: '' },
        }),
    });
    const teachers = [
        teacher('Ash', 'yes'),
        teacher('Birch', 'yes'),
        teacher('Cedar', 'maybe'),
        teacher('Fern'),
    ];
    expect(repliesTo('fire', teachers)).toBe(
        'Yes: Ash and Birch. Maybe: Cedar.'
    );
    expect(repliesTo('knots', teachers)).toBe('');
});

it('names a semester', () => {
    expect(semesterName('spring2027')).toBe('spring 2027');
    expect(semesterName('someday')).toBe('this semester');
});
