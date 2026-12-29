import type { UnitSummary } from '@sol/ts/firebase/api-types';
import { fullName, repliesTo, semesterName, unitsToAsk } from './ask-teachers';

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
/** Students by name, with what each has learned. */
const ask = (
    students: Record<string, Array<string>>,
    plannedIds: Array<string> = [],
    askedIds: Array<string> = []
) =>
    unitsToAsk({
        curriculum,
        students: Object.entries(students).map(([name, learned]) => ({
            id: name,
            name,
            learned: new Set(learned),
        })),
        plannedIds,
        askedIds,
    });

describe('unitsToAsk', () => {
    it('names each student once, on the paths they have started', () => {
        // Fern needs knots for both of their paths.
        const { others } = ask({ Fern: ['fire', 'soil'], Ash: ['soil'] });
        expect(others.map(({ id, close }) => [id, close])).toEqual([
            ['knots', ['Ash', 'Fern']],
            ['fish', ['Fern']],
            ['jam', ['Fern']],
        ]);
    });

    it('lists what would help students finish first', () => {
        const { others } = ask({ Fern: ['a'], Ash: ['a'], Jay: ['soil'] });
        expect(others.map(({ id }) => id)).toEqual(['knots', ...long.slice(1)]);
        expect(others[0]).toMatchObject({ close: ['Jay'], others: [] });
        expect(others[1]).toMatchObject({ close: [], others: ['Ash', 'Fern'] });
    });

    it('counts a student as close if either path is nearly done', () => {
        const shared = {
            paths: [path('Long', long), path('Short', ['b', 'soil'])],
            units: curriculum.units,
        };
        const { others } = unitsToAsk({
            curriculum: shared,
            students: [
                { id: '1', name: 'Fern', learned: new Set(['a', 'soil']) },
            ],
            plannedIds: [],
            askedIds: [],
        });
        expect(others.find(({ id }) => id === 'b')?.close).toEqual(['Fern']);
        expect(others.find(({ id }) => id === 'c')?.others).toEqual(['Fern']);
    });

    it('keeps a planned unit apart, even one on no path', () => {
        const { planned, others } = ask({ Jay: ['soil'] }, [
            'hunting',
            'knots',
        ]);
        expect(planned.map(({ id }) => id)).toEqual(['knots', 'hunting']);
        expect(others).toEqual([]);
    });

    it('still lists a unit staff chose, once nobody needs it', () => {
        expect(ask({}, [], ['fire', 'gone']).others).toEqual([
            { id: 'fire', name: 'Unit fire', close: [], others: [] },
        ]);
    });
});

it('says who would teach a unit', () => {
    const teacher = (firstName: string, reply?: 'yes' | 'maybe' | 'no') => ({
        id: firstName,
        firstName,
        lastName: '',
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

it('names a person, even with only half a name', () => {
    expect(fullName({ firstName: 'Ash' })).toBe('Ash');
    expect(fullName({})).toBe('No name');
});

it('names a semester', () => {
    expect(semesterName('spring2027')).toBe('spring 2027');
    expect(semesterName('someday')).toBe('this semester');
});
