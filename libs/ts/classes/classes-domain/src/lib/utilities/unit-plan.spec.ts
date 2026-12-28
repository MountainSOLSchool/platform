import {
    changePlan,
    plannedUnits,
    semesterAt,
    semesterOrder,
} from './unit-plan';

describe('unit plan', () => {
    it('puts semesters in order across years', () => {
        const order = semesterOrder('fall2026') ?? 0;
        expect(semesterAt(order + 1)).toEqual({
            id: 'winter2027',
            season: 'Winter',
            year: 2027,
        });
        expect(semesterOrder('e2e-semester')).toBeUndefined();
    });

    it('repeats a semester two years later, until someone changes it', () => {
        const plan = { spring2027: ['fire'], spring2028: ['radio'] };
        expect(plannedUnits(plan, 'spring2029')).toEqual(['fire']);
        expect(plannedUnits(plan, 'spring2031')).toEqual(['fire']);
        expect(plannedUnits(plan, 'spring2030')).toEqual(['radio']);
        expect(plannedUnits(plan, 'fall2028')).toEqual([]);
        // Never backward.
        expect(plannedUnits(plan, 'spring2025')).toEqual([]);
    });

    it('changes one semester and leaves the one it repeated alone', () => {
        const plan = changePlan(
            { spring2027: ['fire', 'food'] },
            { semesterId: 'spring2029', unitId: 'fire', isPlanned: false }
        );
        expect(plan).toEqual({
            spring2027: ['fire', 'food'],
            spring2029: ['food'],
        });
    });

    it('keeps an emptied semester empty, and never plans a unit twice', () => {
        const change = { semesterId: 'spring2029', unitId: 'fire' };
        const emptied = changePlan(
            { spring2027: ['fire'] },
            { ...change, isPlanned: false }
        );
        expect(plannedUnits(emptied, 'spring2029')).toEqual([]);
        const twice = changePlan(
            changePlan(emptied, { ...change, isPlanned: true }),
            { ...change, isPlanned: true }
        );
        expect(plannedUnits(twice, 'spring2029')).toEqual(['fire']);
    });
});
