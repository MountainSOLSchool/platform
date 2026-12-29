import { CURRICULUM } from './curriculum.test-helper';
import type { PastClass } from './past-classes';
import { suggestedForStudent } from './suggested-for-student';

const pastClass = (change: Partial<PastClass> = {}): PastClass => ({
    id: 'cooking',
    semesterId: 'summer2026',
    name: 'Camp Cooking',
    description: '',
    startDate: '',
    endDate: '2026-07-02T16:00:00.000Z',
    studentIds: ['juniper', 'rowan'],
    unitIds: ['cookfires'],
    teachesNoUnits: false,
    hasOwnTopics: false,
    notLearned: {},
    ...change,
});
const semesters = [
    { id: 'summer2026', name: 'Summer 2026' },
    { id: 'summer2025', name: 'Summer 2025' },
];
const suggest = (
    classes: Array<PastClass>,
    learned: Array<string> = [],
    studentId = 'juniper'
) =>
    suggestedForStudent(
        studentId,
        learned,
        { semesters, classes },
        CURRICULUM.units,
        '2026-12-28'
    );

describe('suggestedForStudent', () => {
    it('asks once about a unit that several classes taught', () => {
        const older = pastClass({
            id: 'fires',
            semesterId: 'summer2025',
            name: 'Fire',
            endDate: '2025-07-03T16:00:00.000Z',
        });
        expect(suggest([older, pastClass()])).toEqual([
            {
                unitId: 'cookfires',
                name: 'Fire 2.3: Cookfires',
                from: 'Camp Cooking, Summer 2026 · Fire, Summer 2025',
                classes: [
                    { semesterId: 'summer2026', classId: 'cooking' },
                    { semesterId: 'summer2025', classId: 'fires' },
                ],
            },
        ]);
    });

    it('stops once the student has it, or was said not to have learned it', () => {
        expect(suggest([pastClass()], ['cookfires'])).toEqual([]);
        const answered = pastClass({ notLearned: { cookfires: ['juniper'] } });
        expect(suggest([answered])).toEqual([]);
        // It was only about Juniper.
        expect(suggest([answered], [], 'rowan')).toHaveLength(1);
    });

    it('can ask again when a later class teaches it', () => {
        const answered = pastClass({ notLearned: { cookfires: ['juniper'] } });
        const later = pastClass({ id: 'later', name: 'Fire Again' });
        expect(suggest([answered, later])[0].from).toBe(
            'Fire Again, Summer 2026'
        );
    });

    it.each<[string, Partial<PastClass>]>([
        ['staff finished marking', { unitsMarkedOn: '2026-07-03' }],
        ['the student was not in', { studentIds: ['rowan'] }],
        ['is still going', { endDate: '2027-01-30T16:00:00.000Z' }],
        ['only had give-backs', { unitIds: ['trail'] }],
        ['taught a unit that was deleted', { unitIds: ['gone'] }],
    ])('leaves out a class that %s', (_, change) => {
        expect(suggest([pastClass(change)])).toEqual([]);
    });
});
