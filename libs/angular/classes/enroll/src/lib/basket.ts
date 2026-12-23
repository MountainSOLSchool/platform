import { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';

/** What a parent chose for one class. Ids and amounts only, nothing personal. */
export interface ClassPick {
    semesterId: string;
    /** The amount chosen on a sliding scale. */
    amount?: number;
    optionIds: Array<string>;
}

export type Picks = Readonly<Record<string, ClassPick>>;

export interface SemesterCatalog {
    id: string;
    name: string;
    classes: Array<SemesterClass>;
    groups: Array<SemesterClassGroup>;
}

export interface MultiClassDiscount {
    classTypes: Array<string>;
    minimum: number;
    percent: number;
    code: string;
}

export interface BasketRequest {
    codes: Array<string>;
    classes: Array<{
        id: string;
        semesterId: string;
        additionalOptionIds: Array<string>;
    }>;
    userCostsToClassIds: Record<string, number>;
}

export const allClasses = (
    catalog: Array<SemesterCatalog>
): Array<SemesterClass> =>
    catalog.flatMap(({ classes, groups }) => [
        ...classes,
        ...groups.flatMap((group) => group.classes),
    ]);

export const canPick = (aClass: SemesterClass): boolean =>
    !aClass.pausedForEnrollment && !aClass.forInformationOnly;

/** The class a link such as /enroll/classes?add=… asks for, if it's on offer. */
export const findLinked = (
    classId: string | null,
    catalog: Array<SemesterCatalog>
): SemesterClass | undefined =>
    allClasses(catalog).find(
        (aClass) => aClass.id === classId && canPick(aClass)
    );

/**
 * Drop whatever is no longer on offer: classes that closed or filled up,
 * options that were removed, and amounts outside a changed sliding scale.
 */
export function keepAvailable(
    picks: Picks,
    catalog: Array<SemesterCatalog>
): Picks {
    const available = new Map(
        allClasses(catalog)
            .filter(canPick)
            .map((aClass) => [aClass.id, aClass])
    );
    return Object.fromEntries(
        Object.entries(picks).flatMap(([id, pick]) => {
            const aClass = available.get(id);
            if (!aClass) return [];
            const options = aClass.additionalOptions ?? [];
            const { amount, ...rest } = pick;
            return [
                [
                    id,
                    {
                        ...rest,
                        ...(amount !== undefined &&
                            isWithinRange(aClass, amount) && { amount }),
                        optionIds: pick.optionIds.filter((optionId) =>
                            options.some((option) => option.id === optionId)
                        ),
                    },
                ],
            ];
        })
    );
}

export function isWithinRange(aClass: SemesterClass, amount: number): boolean {
    const range = aClass.paymentRange;
    return !!range && amount >= range.lowest && amount <= range.highest;
}

/** Up to four amounts to tap, from the lowest to the highest. */
export function suggestedAmounts({
    paymentRange,
    cost,
}: SemesterClass): Array<number> {
    if (!paymentRange) return [];
    const { lowest, highest } = paymentRange;
    const middle = Math.round((lowest + highest) / 2 / 5) * 5;
    return [...new Set([lowest, middle, cost, highest])]
        .filter((amount) => amount >= lowest && amount <= highest)
        .sort((a, b) => a - b);
}

/** Each child's place counts, so two children in one class are two. */
export function countTowardDiscount(
    picks: Picks,
    catalog: Array<SemesterCatalog>,
    discount: MultiClassDiscount,
    childrenIn: (classId: string) => number = () => 1
): number {
    return allClasses(catalog)
        .filter(
            ({ id, classType }) =>
                id in picks && discount.classTypes.includes(classType)
        )
        .reduce((count, { id }) => count + childrenIn(id), 0);
}

/** The server works out every price; this only says what to price. */
export function toBasketRequest(
    picks: Picks,
    codes: Array<string>
): BasketRequest {
    const entries = Object.entries(picks);
    return {
        codes,
        classes: entries.map(([id, { semesterId, optionIds }]) => ({
            id,
            semesterId,
            additionalOptionIds: optionIds,
        })),
        userCostsToClassIds: Object.fromEntries(
            entries.flatMap(([id, { amount }]) =>
                amount === undefined ? [] : [[id, amount]]
            )
        ),
    };
}
