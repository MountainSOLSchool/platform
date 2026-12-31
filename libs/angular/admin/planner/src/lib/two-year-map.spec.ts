import { semesterAt, type SemesterClass } from '@sol/classes/domain';
import type { UnitSummary } from '@sol/ts/firebase/api-types';
import {
    buildPathMap,
    currentSemester,
    toColumns,
    unitsTaught,
} from './two-year-map';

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

const curriculum = {
    paths: [
        {
            id: 'scout',
            name: 'Scout',
            description: '',
            unitIds: ['fire', 'knots', 'maps'],
            electives: [
                { name: 'Food Elective', unitIds: ['fish', 'jam'] },
                { name: 'Give Back Elective', unitIds: ['video'] },
            ],
        },
    ],
    units: Object.fromEntries([
        unit('fire'),
        unit('knots'),
        unit('maps'),
        unit('fish'),
        unit('jam'),
        unit('video', true),
    ]),
};

const columns = toColumns(currentSemester('winter2027', new Date()));
const build = ({
    taught = {},
    plan = {},
    students = [],
}: {
    taught?: Record<string, Array<string>>;
    plan?: Record<string, Array<string>>;
    students?: Array<Array<string>>;
}) => {
    const map = buildPathMap({
        pathId: 'scout',
        curriculum,
        columns,
        taught: new Map(
            Object.entries(taught).map(([id, units]) => [id, new Set(units)])
        ),
        plan,
        students: students.map((units) => new Set(units)),
    });
    const rows = map.groups.flatMap(({ rows }) => rows);
    return {
        ...map,
        row: (id: string) => {
            const row = rows.find((row) => row.id === id);
            if (!row) throw new Error(`No row for ${id}`);
            return row;
        },
    };
};

describe('two-year map', () => {
    it('shows two years each way', () => {
        expect(columns).toHaveLength(17);
        expect(columns[0].id).toBe('winter2025');
        expect(columns[8]).toMatchObject({ id: 'winter2027', when: 'now' });
        expect(columns[16].id).toBe('winter2029');
    });

    it('goes by the date when the open semester has another kind of name', () => {
        const on = (month: number) =>
            semesterAt(currentSemester('test', new Date(2026, month, 28))).id;
        expect([0, 2, 5, 8, 11].map(on)).toEqual([
            'winter2026',
            'spring2026',
            'summer2026',
            'fall2026',
            'winter2027',
        ]);
    });

    it('says what was taught, missed and planned', () => {
        const { row } = build({
            taught: { fall2026: ['fire'], spring2027: ['maps'] },
            plan: { fall2026: ['fire', 'knots'], spring2027: ['fire', 'maps'] },
        });
        const state = (id: string, semesterId: string) =>
            row(id).cells.find(({ column }) => column.id === semesterId);
        expect(state('fire', 'fall2026')?.state).toBe('taught');
        expect(state('knots', 'fall2026')?.state).toBe('missed');
        expect(state('fire', 'spring2027')).toMatchObject({
            state: 'planned',
            isFixed: false,
        });
        // A class already teaches it.
        expect(state('maps', 'spring2027')).toMatchObject({
            state: 'taught',
            isFixed: true,
        });
        // The plan repeats.
        expect(state('knots', 'fall2028')?.state).toBe('planned');
    });

    it('notes a miss until the unit is taught, and a long gap', () => {
        const plan = { fall2025: ['knots', 'maps'] };
        const { row } = build({ taught: { spring2026: ['maps'] }, plan });
        expect(row('knots').note).toBe('Missed in fall 2025');
        expect(row('maps').note).toBeUndefined();
        expect(row('fire').note).toBe(
            'Not recorded in any class for two years'
        );
    });

    it('counts a choice once, and leaves out give-backs', () => {
        const plan = { spring2027: ['fire', 'knots', 'jam'] };
        const map = build({ plan });
        expect(map.groups.map(({ title }) => title)).toEqual([
            undefined,
            'Choose one: Food',
        ]);
        expect(map.summary).toBe(
            '1 still needs a semester in the next two years.'
        );
        expect(
            build({ plan: { spring2027: [...plan.spring2027, 'maps'] } })
                .summary
        ).toBe('Everything on this path has a semester in the next two years.');
    });

    it('counts only students who have started the path and not finished', () => {
        const { row } = build({
            students: [
                ['fire'],
                ['fire', 'maps', 'fish'],
                ['fire', 'knots', 'maps', 'jam', 'video'],
                ['elsewhere'],
            ],
        });
        expect(row('knots')).toMatchObject({ needs: 2, close: 2 });
        expect(row('fire').needs).toBe(0);
        // The second has already chosen fish.
        expect(row('jam').needs).toBe(1);
    });
});

describe('unitsTaught', () => {
    const aClass = (change: Partial<SemesterClass>) =>
        ({
            enrolledCount: 0,
            endMs: 5,
            unitIds: ['fire'],
            ...change,
        }) as SemesterClass;

    it('leaves out a finished class nobody joined', () => {
        expect(unitsTaught([aClass({})], 10).size).toBe(0);
        expect(unitsTaught([aClass({ enrolledCount: 3 })], 10).size).toBe(1);
        expect(unitsTaught([aClass({})], 1).size).toBe(1);
    });
});
