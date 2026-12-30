import type { AskTeachersResponse } from '@sol/ts/firebase/api-types';
import {
    alreadyThere,
    blankClass,
    classDetails,
    classTitle,
    graduateCount,
    isClose,
    journeys,
    needsAfter,
    startingClasses,
    suggestUnits,
    teacherSays,
    unitsBefore,
    whoNeeds,
} from './semester-draft';

const unit = (id: string, name: string, isRepeatable = false) => ({
    id,
    name,
    description: '',
    category: '',
    isRepeatable,
    prereqUnitIds: [],
});
const units = {
    aid1: unit('aid1', 'Medic 1.1: First aid I'),
    aid2: unit('aid2', 'Medic 1.2: First aid II'),
    fire: unit('fire', 'Fire 1: Basic fire'),
    knots: unit('knots', 'Shelter 1.2: Knots'),
    tarps: unit('tarps', 'Shelter 1.1: Tarps'),
    give: unit('give', 'Give back', true),
};
const curriculum = {
    units,
    paths: [
        {
            id: 'ranger',
            name: 'Ranger',
            description: '',
            unitIds: ['aid1', 'fire'],
            electives: [
                {
                    name: 'Shelter elective',
                    unitIds: ['knots', 'tarps', 'give'],
                },
            ],
        },
        {
            id: 'scout',
            name: 'Scout',
            description: '',
            unitIds: ['aid2'],
            electives: [],
        },
    ],
};
const student = (id: string, name: string, learned: Array<string>) => ({
    id,
    name,
    learned: new Set(learned),
});
const students = [
    student('w', 'Wren', ['aid1']),
    student('f', 'Fern', ['aid1', 'fire']),
    student('n', 'New', []),
];
const all = journeys(curriculum, students, new Set());

const teacher = (
    id: string,
    replies: NonNullable<
        AskTeachersResponse['teachers'][number]['answer']
    >['replies'],
    days: NonNullable<
        AskTeachersResponse['teachers'][number]['answer']
    >['days'] = []
) => ({
    id,
    firstName: id,
    lastName: '',
    answer: { replies, days, idea: '' },
});

describe('who a draft helps', () => {
    it('follows only paths a student has started', () => {
        expect(
            all.map(({ name, path, needs }) => [
                name,
                path,
                needs.map(({ title }) => title),
            ])
        ).toEqual([
            ['Fern', 'Ranger', ['Shelter']],
            ['Wren', 'Ranger', ['Basic fire', 'Shelter']],
        ]);
    });

    it('meets a choice with any one of its units', () => {
        expect(graduateCount(all, new Set(['knots']))).toBe(1);
        expect(graduateCount(all, new Set(['knots', 'fire']))).toBe(2);
        expect(needsAfter(all[1], new Set(['tarps']))).toEqual([
            { title: 'Basic fire', unitIds: ['fire'] },
        ]);
        // Two of its units don't count twice.
        expect(whoNeeds(['knots', 'tarps'], all).close).toEqual([
            'Fern',
            'Wren',
        ]);
    });

    it("assumes earlier semesters, without starting a path that wasn't", () => {
        const ahead = journeys(curriculum, students, new Set(['fire', 'aid2']));
        expect(ahead.map(({ name, needs }) => [name, needs.length])).toEqual([
            ['Fern', 1],
            ['Wren', 1],
        ]);
    });

    it('counts on the picked draft for an earlier semester, or else the map', () => {
        const draft = (id: string, unitId: string) => ({
            id,
            name: id,
            classes: [
                { ...blankClass([unitId]), id: '1' },
                { ...blankClass(['aid2']), id: '2', isOut: true },
            ],
        });
        const plan = { spring2027: ['aid1'], summer2027: ['knots'] };
        const before = (pickedId?: string) => [
            ...unitsBefore(
                ['spring2027', 'summer2027'],
                {
                    spring2027: {
                        drafts: [draft('a', 'tarps'), draft('b', 'fire')],
                        pickedId,
                    },
                },
                plan
            ),
        ];
        expect(before('b')).toEqual(['fire', 'knots']);
        expect(before()).toEqual(['aid1', 'knots']);
    });

    it('suggests what would help most students finish, and never a give-back', () => {
        const suggested = suggestUnits({
            units,
            all,
            taught: new Set(['fire']),
            skip: new Set(['fire', 'tarps']),
            plannedIds: ['aid2'],
        });
        expect(suggested.map(({ unitId, more }) => [unitId, more])).toEqual([
            ['knots', 2],
            ['aid2', 0],
        ]);
    });
});

describe('give-backs, as on the live Ranger path', () => {
    const withGiveBacks = {
        units: {
            ...units,
            own: unit('own', 'Community 2.1: Own', true),
            give2: unit('give2', 'Give back 2', true),
        },
        paths: [
            {
                ...curriculum.paths[0],
                unitIds: ['aid1', 'fire', 'own'],
                electives: [
                    { name: 'Give Back Elective', unitIds: ['give'] },
                    // One a class can teach, so it stays an ordinary need.
                    { name: 'Shelter elective', unitIds: ['knots', 'give2'] },
                ],
            },
        ],
    };
    const on = (...learned: Array<string>) =>
        journeys(withGiveBacks, [student('w', 'Wren', learned)], new Set());

    it("don't stop a student counting as able to graduate", () => {
        const wren = on('aid1');
        expect(wren[0]).toMatchObject({
            needs: [{ title: 'Basic fire' }, { title: 'Shelter' }],
            giveBacks: 2,
        });
        expect(graduateCount(wren, new Set(['fire', 'knots']))).toBe(1);
        const [first] = suggestUnits({
            units: withGiveBacks.units,
            all: wren,
            taught: new Set(['fire']),
            skip: new Set(['fire']),
            plannedIds: ['own'],
        });
        expect(first).toMatchObject({ unitId: 'knots', more: 1 });
    });

    it('still count toward the 4 left, as on every other page', () => {
        expect(on('aid1').map(isClose)).toEqual([true]);
        expect(on('fire').map(isClose)).toEqual([true]);
        // Fire, first aid and shelter, and two give-backs.
        expect(
            isClose({
                ...on('aid1')[0],
                needs: Array(3).fill(on('aid1')[0].needs[0]),
            })
        ).toBe(false);
    });

    it('are not something a draft helps with once nothing else is left', () => {
        expect(on('aid1', 'fire', 'knots')).toEqual([]);
    });
});

describe('a new draft', () => {
    it('puts one theme in one class, with a teacher who said yes on a free day', () => {
        const classes = startingClasses(
            ['fire', 'aid2', 'aid1', 'give', 'gone'],
            units,
            [
                teacher('Ash', { aid1: 'yes', aid2: 'maybe', fire: 'no' }),
                teacher('Birch', { aid1: 'yes', aid2: 'yes', fire: 'maybe' }, [
                    'Mon',
                    'Thu',
                ]),
            ]
        );
        expect(
            classes.map(({ unitIds, teacherId, day }) => [
                unitIds,
                teacherId,
                day,
            ])
        ).toEqual([
            [['fire'], 'Birch', 'Mon'],
            [['aid1', 'aid2'], 'Birch', 'Thu'],
        ]);
        expect(classTitle(classes[1], units)).toBe(
            'First aid I and First aid II'
        );
    });

    it('starts without a teacher when nobody said yes', () => {
        const [fire] = startingClasses(['fire'], units, [
            teacher('Ash', { fire: 'no' }),
        ]);
        expect(fire).toEqual(blankClass(['fire']));
    });
});

describe('what the teacher said', () => {
    const says = (
        replies: Parameters<typeof teacher>[1],
        day = 'Mon',
        unitIds = ['aid1', 'fire']
    ) =>
        teacherSays(
            { ...blankClass(unitIds), teacherId: 'Ash', day },
            [teacher('Ash', replies, ['Mon'])],
            units
        );

    it.each([
        [says({ aid1: 'yes', fire: 'yes' }), 'Ash said yes', true],
        [
            says({ aid1: 'yes', fire: 'yes' }, 'Thu'),
            "Ash said yes, but isn't free on Thursdays",
            false,
        ],
        [
            says({ aid1: 'yes', fire: 'maybe' }),
            'Ash said maybe to Basic fire',
            false,
        ],
        [
            says({ fire: 'maybe' }, 'Thu', ['fire']),
            "Ash said maybe, and isn't free on Thursdays",
            false,
        ],
        [
            says({ aid1: 'no', fire: 'yes' }),
            'Ash said no to First aid I',
            false,
        ],
        [says({ aid1: 'yes' }), "Ash hasn't said yes to all of this", false],
        [says({}, '', []), "Ash hasn't said yes to all of this", false],
    ])('%j', (said, text, isReady) => {
        expect(said).toEqual({ text, isReady });
    });

    it('notices a teacher who has left', () => {
        expect(
            teacherSays(
                { ...blankClass(['fire']), teacherId: 'gone' },
                [],
                units
            ).text
        ).toBe('No teacher yet');
    });
});

describe('alreadyThere', () => {
    const existing = [
        { id: 'a', name: 'Fire Club', unitIds: ['fire', 'knots'] },
        { id: 'b', name: 'Open House', unitIds: [] },
    ];
    const say = (name: string, ...unitIds: Array<string>) =>
        alreadyThere({ name, unitIds }, existing);

    it('spots the same name, or a unit in common', () => {
        expect(say(' open house')).toContain('a class with this name');
        expect(say('Flames', 'fire')).toBe('Fire Club already teaches this.');
        expect(say('Flames', 'fire', 'tarps')).toBe(
            'Fire Club already teaches some of this.'
        );
        expect(say('Tarps', 'tarps')).toBe('');
        expect(say('Little Ones')).toBe('');
    });
});

describe('classDetails', () => {
    it("says so when there's no unit or teacher left to use", () => {
        expect(
            classDetails(
                {
                    ...blankClass(['removed']),
                    title: 'Flames',
                    teacherId: 'left',
                },
                [],
                units
            )
        ).toMatch(/^No units yet · No day yet · No teacher yet/);
    });

    it('says which grades a class would start with', () => {
        const details = (audience: string) =>
            classDetails(
                { ...blankClass(['fire']), title: 'Flames', audience },
                [],
                units
            );
        expect(details('Grades 6 to 12')).toMatch(
            /^Basic fire · No day yet · No teacher yet · Grades 6 to 12$/
        );
        expect(details('Teens')).toContain(
            'Grades 2 to 12 until you change them (the draft says "Teens")'
        );
    });
});
