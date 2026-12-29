import type { SemesterClass } from '@sol/classes/domain';
import type { UnitSummary } from '@sol/ts/firebase/api-types';
import { toOakPaths } from './curriculum';
import { drawStudentOak, planOak } from './oak-picture';
import { pathProgress } from '@sol/classes/domain';
import { openClassesByUnit } from './open-classes';
import { buildStudentOak } from './student-oak';

const unit = (
    id: string,
    category: string,
    prereqUnitIds: Array<string> = []
): [string, UnitSummary] => [
    id,
    {
        id,
        name: `Code 1.1: ${id}`,
        description: `Learn ${id}.`,
        category,
        isRepeatable: false,
        prereqUnitIds,
    },
];

const curriculum = {
    paths: [
        {
            id: 'r',
            name: 'Ranger',
            description: '',
            unitIds: ['tinder', 'cooking', 'maps'],
            electives: [{ name: 'Give Back Elective', unitIds: ['trail'] }],
        },
        {
            id: 's',
            name: 'Scout',
            description: '',
            unitIds: ['wet', 'dark', 'cold'],
            electives: [],
        },
    ],
    units: Object.fromEntries([
        unit('tinder', 'fire'),
        unit('cooking', 'fire', ['tinder']),
        unit('maps', 'navigation'),
        unit('trail', 'give back', ['maps']),
        unit('wet', 'fire'),
        unit('dark', 'navigation'),
        unit('cold', 'shelter'),
        unit('loose', 'fire'),
    ]),
};

const aClass = (change: Partial<SemesterClass>) =>
    ({
        id: 'c',
        semesterId: 'winter',
        title: 'Winter Scouts',
        startMs: 5,
        registrationEndMs: 100,
        pausedForEnrollment: false,
        forInformationOnly: false,
        ...change,
    }) as SemesterClass;

function oakFor(
    completedUnitIds: Array<string>,
    openClasses = new Map<string, SemesterClass>()
) {
    const oakPaths = toOakPaths(curriculum.paths, curriculum.units);
    return buildStudentOak({
        name: 'Robin',
        completedUnitIds,
        curriculum,
        oakPaths,
        groupOrder: planOak(oakPaths),
        openClasses,
    });
}

describe('buildStudentOak', () => {
    const states = (oak: ReturnType<typeof oakFor>) =>
        Object.fromEntries(
            oak.stops.flatMap(({ units }) =>
                units.map(({ id, state }) => [id, state])
            )
        );

    it('starts young, with everything on Ranger', () => {
        const oak = oakFor([]);
        expect(oak.isYoung).toBe(true);
        expect(oak.stops[0].summary).toBe('0 of 4 Ranger units learned');
        expect(states(oak)).toEqual({
            tinder: 'ready',
            cooking: 'later',
            maps: 'ready',
            trail: 'ready',
        });
    });

    it('says the same as the staff list of who is close to finishing', () => {
        const learned = ['tinder', 'trail', 'loose'];
        const ranger = pathProgress(
            curriculum.paths[0],
            new Set(learned),
            curriculum.units
        );
        expect(ranger).toEqual({
            total: 4,
            left: 2,
            unitIds: ['cooking', 'maps'],
            choices: [],
        });
        expect(oakFor(learned).stops[0].summary).toBe(
            `${ranger.total - ranger.left} of ${ranger.total} Ranger units learned`
        );
    });

    it('says what to learn first', () => {
        const cooking = oakFor([])
            .stops.flatMap(({ units }) => units)
            .find(({ id }) => id === 'cooking');
        expect(cooking?.after).toEqual(['tinder']);
    });

    it('counts a choice once, however many were learned', () => {
        expect(oakFor(['tinder', 'trail']).stops[0].summary).toBe(
            '2 of 4 Ranger units learned'
        );
    });

    it('grows a shoot for a unit learned early', () => {
        const oak = oakFor(['tinder', 'wet']);
        expect(oak.isYoung).toBe(true);
        expect(oak.shoots).toEqual([['Scout', 'wet']]);
        expect(oak.stops.at(-1)).toMatchObject({
            title: 'Scout Path',
            note: '1 learned',
        });
    });

    it('grows limbs once there are too many shoots, or Ranger is finished', () => {
        expect(oakFor(['wet', 'dark', 'cold'])).toMatchObject({
            isYoung: false,
            paths: ['Ranger', 'Scout'],
        });
        expect(oakFor(['tinder', 'cooking', 'maps', 'trail'])).toMatchObject({
            isYoung: false,
            paths: ['Ranger'],
        });
    });

    it('starts one path, not two, for a unit they share', () => {
        const shared = { ...curriculum.paths[1], id: 'p', name: 'Provider' };
        curriculum.paths.push({ ...shared, unitIds: ['wet'] });
        const oak = oakFor(['wet', 'dark']);
        curriculum.paths.pop();
        expect(oak.shoots).toEqual([
            ['Scout', 'wet'],
            ['Scout', 'dark'],
        ]);
    });

    it('keeps a learned unit that is on no path', () => {
        expect(oakFor(['loose']).stops.at(-1)).toMatchObject({
            title: 'Also learned',
            units: [{ id: 'loose', state: 'learned' }],
        });
    });

    it('points to an open class only for a unit the student is ready for', () => {
        const open = new Map([
            ['cooking', aClass({ title: 'Too soon' })],
            ['maps', aClass({})],
        ]);
        const oak = oakFor([], open);
        expect(oak.next).toMatchObject({
            unit: 'maps',
            openClass: { title: 'Winter Scouts' },
        });
        expect(states(oak)['cooking']).toBe('later');
    });

    it.each([[[]], [['tinder', 'wet']], [['wet', 'dark', 'cold']]])(
        'draws %j, with a view of every stop',
        (completed: Array<string>) => {
            const oak = oakFor(completed);
            const { svg, views } = drawStudentOak(oak);
            expect(svg).not.toMatch(/NaN|undefined/);
            expect(
                oak.stops.filter(({ id }) => !views[id]).map(({ id }) => id)
            ).toEqual([]);
        }
    );
});

describe('openClassesByUnit', () => {
    it('takes the first class a student can still join', () => {
        const byUnit = openClassesByUnit(
            [
                {
                    classes: [
                        aClass({ id: 'later', startMs: 9, unitIds: ['a'] }),
                        aClass({ id: 'soon', startMs: 6, unitIds: ['a'] }),
                        aClass({
                            id: 'closed',
                            registrationEndMs: 1,
                            unitIds: ['a', 'b'],
                        }),
                        aClass({
                            id: 'full',
                            pausedForEnrollment: true,
                            unitIds: ['b'],
                        }),
                    ],
                    groups: [
                        {
                            id: 'g',
                            name: 'Bundle',
                            cost: 1,
                            classes: [
                                aClass({ id: 'grouped', unitIds: ['c'] }),
                            ],
                        },
                    ],
                },
            ],
            50
        );
        expect(byUnit.get('a')?.id).toBe('soon');
        expect(byUnit.get('c')?.id).toBe('grouped');
        expect(byUnit.has('b')).toBe(false);
    });
});
