import { CURRICULUM } from './curriculum.test-helper';
import { type PastClass, toDos } from './past-classes';

const pastClass = (change: Partial<PastClass> = {}): PastClass => ({
    id: 'creek',
    semesterId: 'summer2026',
    name: 'Creek Walk',
    description: '',
    startDate: '2026-06-15T16:00:00.000Z',
    endDate: '2026-06-18T16:00:00.000Z',
    studentIds: ['juniper', 'rowan'],
    unitIds: ['cookfires'],
    teachesNoUnits: false,
    hasOwnTopics: false,
    notLearned: {},
    ...change,
});
const find = (
    change: Partial<PastClass>,
    learned: Record<string, Array<string>> = {}
) =>
    toDos(
        [pastClass(change)],
        new Map(Object.entries(learned).map(([id, u]) => [id, new Set(u)])),
        CURRICULUM,
        '2026-12-28'
    );

describe('toDos', () => {
    it('lists a class until everyone has all it taught', () => {
        const unitIds = ['cookfires', 'knots'];
        const juniper = ['cookfires', 'knots'];
        expect(find({ unitIds }, { juniper, rowan: ['knots'] })).toEqual([
            expect.objectContaining({
                students: 2,
                marked: 1,
                units: ['Fire 2.3: Cookfires', 'Shelter 1.2: Knots Intensive'],
            }),
        ]);
        expect(find({ unitIds }, { juniper, rowan: juniper })).toEqual([]);
    });

    it('counts a student who was said not to have learned it', () => {
        const notLearned = { cookfires: ['rowan'] };
        expect(find({ notLearned })[0].marked).toBe(1);
        expect(find({ notLearned }, { juniper: ['cookfires'] })).toEqual([]);
    });

    it('asks what a class taught when nobody said', () => {
        const [toDo] = find({ name: 'Tarpology', unitIds: [] });
        expect(toDo.suggestions?.map(({ unitId }) => unitId)).toEqual([
            'tarps',
        ]);
    });

    it.each<[string, Partial<PastClass>]>([
        ['staff finished it', { unitsMarkedOn: '2026-07-01' }],
        ['it taught none', { unitIds: [], teachesNoUnits: true }],
        ['nobody was in it', { studentIds: [] }],
        ['it is still going', { endDate: '2027-01-30T16:00:00.000Z' }],
        ['nobody knows when it was', { startDate: '', endDate: '' }],
        ['it only has give-backs', { unitIds: ['trail'] }],
        ['it has topics of its own', { unitIds: [], hasOwnTopics: true }],
        ['it was for Mallards', { unitIds: [], name: 'Intro to Mallards' }],
    ])('leaves out a class when %s', (_, change) => {
        expect(find(change)).toEqual([]);
    });

    it('sets aside classes from before summer 2025', () => {
        expect(find({})[0].isOlder).toBe(false);
        expect(find({ endDate: '2025-05-20T16:00:00.000Z' })[0].isOlder).toBe(
            true
        );
    });
});
