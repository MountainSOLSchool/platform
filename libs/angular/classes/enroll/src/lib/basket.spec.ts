import { SemesterClass } from '@sol/classes/domain';
import {
    countTowardDiscount,
    findLinked,
    keepAvailable,
    suggestedAmounts,
    toBasketRequest,
} from './basket';

const aClass = (overrides: Partial<SemesterClass> = {}): SemesterClass => ({
    title: 'Class',
    startMs: 0,
    endMs: 0,
    registrationEndMs: 0,
    id: 'a',
    classType: 'Workshop',
    gradeRangeStart: 2,
    gradeRangeEnd: 5,
    description: '',
    cost: 100,
    location: '',
    instructors: [],
    dailyTimes: '',
    weekday: 'M',
    enrolledCount: 0,
    live: true,
    pausedForEnrollment: false,
    studentIds: [],
    semesterId: 's',
    forInformationOnly: false,
    ...overrides,
});

const catalog = (
    classes: Array<SemesterClass>,
    grouped: Array<SemesterClass> = []
) => [
    {
        id: 's',
        name: 'Winter',
        classes,
        groups: [{ id: 'g', name: 'Full day', cost: 1, classes: grouped }],
    },
];
const pick = { semesterId: 's', optionIds: [] };

describe('keepAvailable', () => {
    it('keeps open classes, bundled or not', () => {
        const picks = { a: pick, b: pick };
        expect(
            keepAvailable(picks, catalog([aClass()], [aClass({ id: 'b' })]))
        ).toEqual(picks);
    });

    it('drops classes that are gone, full or for information only', () => {
        expect(
            keepAvailable(
                { gone: pick, full: pick, info: pick },
                catalog([
                    aClass({ id: 'full', pausedForEnrollment: true }),
                    aClass({ id: 'info', forInformationOnly: true }),
                ])
            )
        ).toEqual({});
    });

    it('drops removed options and amounts outside the range', () => {
        const sliding = aClass({
            paymentRange: { lowest: 60, highest: 140 },
            additionalOptions: [{ id: 'early', description: '', cost: 5 }],
        });
        expect(
            keepAvailable(
                {
                    a: {
                        semesterId: 's',
                        amount: 20,
                        optionIds: ['early', 'old'],
                    },
                },
                catalog([sliding])
            )
        ).toEqual({ a: { semesterId: 's', optionIds: ['early'] } });
    });
});

it('finds the class a link asks for, unless it is full or gone', () => {
    const offered = catalog(
        [aClass(), aClass({ id: 'full', pausedForEnrollment: true })],
        [aClass({ id: 'bundled' })]
    );
    expect(findLinked('a', offered)?.id).toBe('a');
    expect(findLinked('bundled', offered)?.id).toBe('bundled');
    expect(findLinked('full', offered)).toBeUndefined();
    expect(findLinked('gone', offered)).toBeUndefined();
    expect(findLinked(null, offered)).toBeUndefined();
});

describe('suggestedAmounts', () => {
    it('offers the lowest, middle, usual and highest amounts once each', () => {
        expect(
            suggestedAmounts(
                aClass({
                    cost: 100,
                    paymentRange: { lowest: 60, highest: 140 },
                })
            )
        ).toEqual([60, 100, 140]);
        expect(
            suggestedAmounts(
                aClass({
                    cost: 120,
                    paymentRange: { lowest: 60, highest: 140 },
                })
            )
        ).toEqual([60, 100, 120, 140]);
    });

    it('offers nothing for a fixed price', () => {
        expect(suggestedAmounts(aClass())).toEqual([]);
    });
});

it('counts only picked classes of the discounted types', () => {
    const discount = {
        classTypes: ['Workshop'],
        minimum: 2,
        percent: 10,
        code: 'X',
    };
    expect(
        countTowardDiscount(
            { a: pick, b: pick },
            catalog([
                aClass(),
                aClass({ id: 'b', classType: 'Camp' }),
                aClass({ id: 'c' }),
            ]),
            discount
        )
    ).toBe(1);
});

it('counts a class once for each child in it', () => {
    const discount = {
        classTypes: ['Workshop'],
        minimum: 3,
        percent: 10,
        code: 'X',
    };
    expect(
        countTowardDiscount(
            { a: pick, c: pick },
            catalog([aClass(), aClass({ id: 'c' })]),
            discount,
            (id) => (id === 'a' ? 2 : 1)
        )
    ).toBe(3);
});

it('sends a chosen amount only for classes that have one', () => {
    expect(
        toBasketRequest(
            { a: { ...pick, amount: 60 }, b: { ...pick, optionIds: ['o'] } },
            ['X']
        )
    ).toEqual({
        codes: ['X'],
        classes: [
            { id: 'a', semesterId: 's', additionalOptionIds: [] },
            { id: 'b', semesterId: 's', additionalOptionIds: ['o'] },
        ],
        userCostsToClassIds: { a: 60 },
    });
});
