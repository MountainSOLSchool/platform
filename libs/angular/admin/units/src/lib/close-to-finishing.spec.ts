import type { SemesterClass } from '@sol/classes/domain';
import type {
    FullUnitsAndPathsResponse,
    UnitSummary,
} from '@sol/ts/firebase/api-types';
import {
    closeToFinishing,
    type ClassWithStudents,
    pastYear,
} from './close-to-finishing';

const unit = (
    id: string,
    prereqUnitIds: Array<string> = []
): [string, UnitSummary] => [
    id,
    {
        id,
        name: id,
        description: '',
        category: 'fire',
        isRepeatable: false,
        prereqUnitIds,
    },
];

const curriculum: FullUnitsAndPathsResponse = {
    paths: [
        {
            id: 'steward',
            name: 'Stewardship',
            description: '',
            unitIds: ['soil', 'trees', 'gone'],
            electives: [],
        },
        {
            id: 'ranger',
            name: 'Ranger',
            description: '',
            // As in the real records, `video` is both required and a choice.
            unitIds: ['fire', 'cookfires', 'maps', 'video'],
            electives: [
                { name: 'Give Back Elective', unitIds: ['video', 'trail'] },
            ],
        },
    ],
    units: Object.fromEntries([
        unit('fire'),
        unit('cookfires', ['fire']),
        unit('maps'),
        unit('video'),
        unit('trail'),
        unit('soil'),
        unit('trees'),
    ]),
};

const find = (
    learned: Record<string, Array<string>>,
    within = 2,
    open: Array<string> = [],
    currentClasses: Array<ClassWithStudents> = []
) =>
    closeToFinishing({
        curriculum,
        students: ['Fern', 'Ash', 'Wren'].map((name) => ({ id: name, name })),
        learned: new Map(
            Object.entries(learned).map(([id, units]) => [id, new Set(units)])
        ),
        openClasses: new Map(
            open.map((id) => [id, { title: `${id} class` } as SemesterClass])
        ),
        currentClasses,
        within,
    });
const names = (paths: ReturnType<typeof find>) =>
    paths.map(({ title, students }) => [
        title,
        ...students.map(({ name }) => name),
    ]);

describe('closeToFinishing', () => {
    it('lists the closest first, with Ranger ahead of the other paths', () => {
        const found = find(
            {
                Fern: ['fire', 'maps', 'soil'],
                Ash: ['fire', 'maps', 'trail'],
                Wren: ['fire', 'cookfires', 'video'],
            },
            2
        );
        expect(names(found)).toEqual([
            ['Ranger', 'Ash', 'Wren', 'Fern'],
            ['Steward', 'Fern', 'Ash', 'Wren'],
        ]);
    });

    it('leaves out anyone who has finished, or has too many left', () => {
        const done = ['fire', 'cookfires', 'maps', 'trail'];
        expect(names(find({ Fern: done, Ash: ['fire'] }, 1))).toEqual([]);
        expect(names(find({ Fern: done, Ash: ['fire'] }, 3))[0]).toEqual([
            'Ranger',
            'Ash',
        ]);
    });

    it('says what each still needs, counting a choice once', () => {
        const [ranger] = find({ Fern: ['fire', 'maps'] });
        expect(ranger.students[0]).toMatchObject({
            left: 2,
            needs: [{ name: 'cookfires' }, { name: 'One Give Back Elective' }],
        });
    });

    it('names an open class only when the student is ready for its unit', () => {
        const needs = (learned: Array<string>) =>
            find({ Fern: learned }, 2, ['cookfires', 'trail'])[0].students[0]
                .needs;
        expect(needs(['fire', 'maps'])).toEqual([
            { name: 'cookfires', note: 'Open now: cookfires class' },
            { name: 'One Give Back Elective', note: 'Open now: trail class' },
        ]);
        expect(needs(['maps', 'video'])).toEqual([
            { name: 'fire', note: undefined },
            { name: 'cookfires', note: undefined },
        ]);
    });

    it('says when the student is already signed up for a class that teaches it', () => {
        const [ranger] = find(
            { Fern: ['fire', 'maps', 'trail'], Ash: ['fire', 'maps', 'trail'] },
            1,
            ['cookfires'],
            [
                {
                    title: 'Winter Scouts',
                    endMs: 1,
                    studentIds: ['Fern'],
                    unitIds: ['cookfires'],
                },
            ]
        );
        expect(
            ranger.students.map(({ name, needs }) => [name, needs[0].note])
        ).toEqual([
            ['Ash', 'Open now: cookfires class'],
            ['Fern', 'Signed up for Winter Scouts'],
        ]);
    });

    it('says when Ranger has to be finished first', () => {
        const steward = (learned: Array<string>) =>
            find({ Fern: learned }).find(({ id }) => id === 'steward')
                ?.students[0].isRangerUnfinished;
        expect(steward(['soil'])).toBe(true);
        expect(steward(['soil', 'fire', 'cookfires', 'maps', 'trail'])).toBe(
            false
        );
    });
});

describe('pastYear', () => {
    const semesters = ['s6', 's5', 's4', 's3', 's2', 's1'].map((id) => ({
        id,
    }));

    it('takes the three semesters before this one, and any after it', () => {
        expect(pastYear(semesters, 's5')).toEqual([
            's6',
            's5',
            's4',
            's3',
            's2',
        ]);
    });

    it('starts from the newest when none is current', () => {
        expect(pastYear(semesters, undefined)).toEqual([
            's6',
            's5',
            's4',
            's3',
        ]);
    });
});
