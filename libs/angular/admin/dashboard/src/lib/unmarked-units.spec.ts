import { makeClass } from './make-class.test-helper';
import { unmarkedUnits } from './unmarked-units';

describe('unmarkedUnits', () => {
    const TODAY = '2027-03-08';
    const ended = { lastDay: '2027-03-05', unitsToMark: 2 };
    const ids = (change: Parameters<typeof makeClass>[0]) =>
        unmarkedUnits([makeClass({ ...ended, ...change })], TODAY).map(
            ({ id }) => id
        );

    it('opens the class that ended', () => {
        expect(unmarkedUnits([makeClass(ended)], TODAY)).toEqual([
            expect.objectContaining({
                label: 'Units not marked',
                text: 'Forest Explorers ended Mar 5. Mark what its 9 children learned.',
                path: ['/admin/units'],
                query: { semesterId: 'winter2027', classId: 'forest' },
            }),
        ]);
    });

    it('goes away once they are marked', () => {
        expect(ids({ unitsMarkedOn: '2027-03-06' })).toEqual([]);
    });

    it('waits until the day after the last one', () => {
        expect(ids({ lastDay: TODAY })).toEqual([]);
    });

    it('leaves out classes with nobody in them, or nothing to mark', () => {
        expect(ids({ enrolledCount: 0 })).toEqual([]);
        expect(ids({ unitsToMark: 0 })).toEqual([]);
    });

    it('leaves out classes from before staff were reminded', () => {
        expect(ids({ lastDay: '2026-07-30' })).toEqual([]);
        expect(ids({ lastDay: '2026-11-19' })).toEqual(['units-forest']);
    });

    it('counts ones taken down, or set to information only', () => {
        expect(ids({ live: false })).toEqual(['units-forest']);
        expect(ids({ forInformationOnly: true })).toEqual(['units-forest']);
    });

    it('puts the longest waiting first', () => {
        const classes = [
            makeClass({ ...ended, id: 'late' }),
            makeClass({ ...ended, id: 'early', lastDay: '2027-02-20' }),
        ];
        expect(unmarkedUnits(classes, TODAY).map(({ id }) => id)).toEqual([
            'units-early',
            'units-late',
        ]);
    });
});
