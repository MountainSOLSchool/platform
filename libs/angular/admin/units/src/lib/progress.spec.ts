import type {
    GetCompletedUnitsResponse,
    UnitSummary,
} from '@sol/ts/firebase/api-types';
import {
    describeChanges,
    formatDate,
    setUnit,
    toProgress,
    toRequest,
} from './progress';

const response: GetCompletedUnitsResponse = {
    completedUnits: [
        { type: 'regular', unitId: 'fire' },
        {
            type: 'repeatable',
            unitId: 'video',
            recordedDate: '2026-01-01',
            appliedToPath: 'Scout',
        },
        { type: 'regular', unitId: 'no-longer-exists' },
        { type: 'repeatable', unitId: 'video', recordedDate: '2026-01-01' },
    ],
};
const unit = (name: string) => ({ name }) as UnitSummary;
const units = {
    fire: unit('Fire 1'),
    knots: unit('Knots'),
    video: unit('Video'),
};

describe('progress', () => {
    const before = toProgress(response);

    it('saves back everything it was given when nothing changed', () => {
        expect(toRequest('robin', before)).toEqual({
            studentId: 'robin',
            completedUnitIds: ['fire', 'no-longer-exists'],
            repeatableCompletions: [
                {
                    unitId: 'video',
                    recordedDate: '2026-01-01',
                    appliedToPath: 'Scout',
                },
                {
                    unitId: 'video',
                    recordedDate: '2026-01-01',
                    appliedToPath: undefined,
                },
            ],
        });
        expect(describeChanges(before, before, units)).toEqual([]);
    });

    it('adds and removes units without touching the rest', () => {
        const after = setUnit(setUnit(before, 'knots', true), 'fire', false);
        expect(toRequest('robin', after).completedUnitIds).toEqual([
            'no-longer-exists',
            'knots',
        ]);
        expect(after.giveBacks).toBe(before.giveBacks);
        expect(describeChanges(before, after, units)).toEqual([
            { kind: 'added', text: 'Knots' },
            { kind: 'removed', text: 'Fire 1' },
        ]);
    });

    it('sees no change when a unit is checked and unchecked again', () => {
        const after = setUnit(setUnit(before, 'fire', false), 'fire', true);
        expect(describeChanges(before, after, units)).toEqual([]);
    });

    it('tells apart two give-backs on the same day', () => {
        const [first, second] = before.giveBacks;
        const after = {
            ...before,
            giveBacks: [
                { ...second, appliedToPath: 'Ranger' },
                { key: 'new', unitId: 'video', recordedDate: '2026-02-02' },
            ],
        };
        expect(first.key).not.toBe(second.key);
        expect(describeChanges(before, after, units)).toEqual([
            { kind: 'changed', text: 'Video, from no path to Ranger' },
            { kind: 'added', text: 'Video, for no path' },
            { kind: 'removed', text: 'Video, for Scout' },
        ]);
    });

    it('shows dates as days, and anything else as it was stored', () => {
        expect(formatDate('2026-01-01')).toBe('1/1/2026');
        expect(formatDate('2026-01-01T17:00:00.000Z')).toBe('1/1/2026');
        expect(formatDate('last spring')).toBe('last spring');
    });
});
