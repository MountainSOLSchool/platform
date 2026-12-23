import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';
import {
    describePrice,
    findUnassigned,
    signedMoney,
    takersOf,
    toCheckoutChildren,
} from './order';

const fern = { id: 'fern', firstName: 'Fern' };
const wren = { id: 'wren', firstName: 'Wren' };
const creek = {
    id: 'creek',
    title: 'Creek Walk',
    cost: 100,
    weekday: 'M',
    startMs: Date.parse('2027-03-01T17:00:00Z'),
    endMs: Date.parse('2027-03-29T17:00:00Z'),
} as SemesterClass;
const pond = {
    id: 'pond',
    title: 'Pond Life',
    cost: 80,
    additionalOptions: [{ id: 'early', description: 'Early', cost: 5 }],
} as SemesterClass;

describe('who takes what', () => {
    it('is clear with one child, and never guessed with more', () => {
        expect(takersOf('creek', [fern], {})).toEqual([fern]);
        expect(takersOf('creek', [fern, wren], {})).toEqual([]);
        expect(
            takersOf('creek', [fern, wren], { creek: ['wren', 'gone'] })
        ).toEqual([wren]);
    });

    it('asks about classes nobody is in and children without a class', () => {
        const both = [creek, pond];
        expect(findUnassigned(both, [fern], {})).toEqual([]);
        expect(findUnassigned(both, [fern, wren], { creek: ['fern'] })).toEqual(
            ['Choose who is in Pond Life', 'Choose a class for Wren']
        );
    });

    it("sends each child's own classes, options and amount", () => {
        const picks = {
            creek: { semesterId: 's', optionIds: [], amount: 60 },
            pond: { semesterId: 's', optionIds: ['early'] },
        };
        expect(
            toCheckoutChildren(picks, [fern, wren], {
                creek: ['fern', 'wren'],
                pond: ['wren'],
            })
        ).toEqual([
            {
                childId: 'fern',
                classes: [
                    { id: 'creek', semesterId: 's', optionIds: [], amount: 60 },
                ],
            },
            {
                childId: 'wren',
                classes: [
                    { id: 'creek', semesterId: 's', optionIds: [], amount: 60 },
                    { id: 'pond', semesterId: 's', optionIds: ['early'] },
                ],
            },
        ]);
    });
});

describe('describePrice', () => {
    const child = {
        childId: 'fern',
        classes: [
            { id: 'creek', semesterId: 's', optionIds: [] },
            { id: 'pond', semesterId: 's', optionIds: ['early'] },
        ],
    };
    const fullDay = {
        name: 'Full day',
        classes: [creek, pond],
    } as SemesterClassGroup;

    it('always adds up to the total', () => {
        const lines = describePrice(
            child,
            {
                originalTotal: 155,
                total: 130,
                discounts: [
                    { code: 'MULTI', amount: 15, isShared: true },
                    { code: 'FRIEND', amount: 10 },
                    { code: 'UNUSED', amount: 0 },
                ],
            },
            [creek, pond],
            [fullDay],
            { code: 'MULTI', percent: 10, minimum: 2 }
        );
        expect(lines).toEqual([
            {
                label: 'Creek Walk',
                detail: 'Mondays, Mar 1 to Mar 29',
                amount: 100,
            },
            { label: 'Pond Life', detail: '', amount: 80 },
            { label: 'Early', amount: 5 },
            { label: 'Full day', amount: -30 },
            {
                label: '10% off 2 or more classes in your family',
                amount: -15,
            },
            { label: 'Code FRIEND', amount: -10 },
        ]);
        expect(lines.reduce((sum, { amount }) => sum + amount, 0)).toBe(130);
    });
});

it('writes money the way a receipt does', () => {
    expect([100, -18.5, 0].map(signedMoney)).toEqual([
        '$100',
        '-$18.50',
        'Free',
    ]);
});
