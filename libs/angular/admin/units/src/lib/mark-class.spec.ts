import { learnedUnits, setMarked, toChanges, toUndo } from './mark-class';

describe('marking a class', () => {
    it('groups what was ticked by student', () => {
        let marks = setMarked(new Map(), 'fire', ['juniper', 'rowan'], true);
        marks = setMarked(marks, 'knots', ['juniper'], true);
        marks = setMarked(marks, 'fire', ['rowan'], false);
        expect(toChanges(marks)).toEqual([
            { studentId: 'juniper', add: ['fire', 'knots'], remove: [] },
        ]);
    });

    it('undoes only what changed', () => {
        expect(
            toUndo([
                { studentId: 'juniper', add: ['fire'], remove: [] },
                { studentId: 'rowan', add: [], remove: [] },
            ])
        ).toEqual([{ studentId: 'juniper', add: [], remove: ['fire'] }]);
    });

    it("doesn't count a give-back as a unit already learned", () => {
        expect(
            learnedUnits({
                completedUnits: [
                    { type: 'regular', unitId: 'fire' },
                    {
                        type: 'repeatable',
                        unitId: 'trail',
                        recordedDate: '2026-01-01',
                    },
                ],
            })
        ).toEqual(new Set(['fire']));
    });
});
