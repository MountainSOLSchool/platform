import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';
import type { CheckoutChild, CheckoutPrice } from '@sol/ts/firebase/api-types';
import type { Picks } from '../basket';
import { describeDates, describeDays, money } from '../describe-class';

type Taking = Readonly<Record<string, Array<string>>>;
interface Named {
    id: string;
    firstName: string;
}

/** Who is taking a class. With one child going, there's nothing to ask. */
export function takersOf(
    classId: string,
    going: Array<Named>,
    taking: Taking
): Array<Named> {
    return going.length === 1
        ? going
        : going.filter(({ id }) => taking[classId]?.includes(id));
}

/** What still needs an answer before this can be priced. */
export function findUnassigned(
    classes: Array<Pick<SemesterClass, 'id' | 'title'>>,
    going: Array<Named>,
    taking: Taking
): Array<string> {
    const takers = classes.map(({ id }) => takersOf(id, going, taking));
    return [
        ...classes
            .filter((_, index) => takers[index].length === 0)
            .map(({ title }) => `Choose who is in ${title}`),
        ...going
            .filter((child) => !takers.some((group) => group.includes(child)))
            .map(({ firstName }) => `Choose a class for ${firstName}`),
    ];
}

export const toCheckoutChildren = (
    picks: Picks,
    going: Array<Named>,
    taking: Taking
): Array<CheckoutChild> =>
    going.map((child) => ({
        childId: child.id,
        classes: Object.entries(picks)
            .filter(([classId]) =>
                takersOf(classId, going, taking).includes(child)
            )
            .map(([id, { semesterId, optionIds, amount }]) => ({
                id,
                semesterId,
                optionIds,
                ...(amount !== undefined && { amount }),
            })),
    }));

export interface PriceLine {
    label: string;
    detail?: string;
    amount: number;
}

/**
 * Lines that add up to one child's price. The server decides the total; what
 * the listed prices don't explain is what a bundle saves.
 */
export function describePrice(
    child: CheckoutChild,
    price: CheckoutPrice,
    classes: Array<SemesterClass>,
    groups: Array<SemesterClassGroup>,
    multiClass?: { code: string; percent: number; minimum: number }
): Array<PriceLine> {
    const listed = child.classes.flatMap(({ id, amount, optionIds }) => {
        const aClass = classes.find((other) => other.id === id);
        return aClass
            ? [
                  {
                      label: aClass.title,
                      detail: [
                          describeDays(aClass.weekday),
                          describeDates(aClass),
                      ]
                          .filter(Boolean)
                          .join(', '),
                      amount: amount ?? aClass.cost,
                  },
                  ...(aClass.additionalOptions ?? [])
                      .filter((option) => optionIds.includes(option.id))
                      .map(({ description, cost }) => ({
                          label: description,
                          amount: cost,
                      })),
              ]
            : [];
    });
    const saved =
        price.originalTotal -
        listed.reduce((sum, { amount }) => sum + amount, 0);
    const bundle = groups.find((group) =>
        group.classes.every(({ id }) =>
            child.classes.some((other) => other.id === id)
        )
    );
    return [
        ...listed,
        ...(Math.abs(saved) >= 0.01
            ? [{ label: bundle?.name ?? 'Bundle price', amount: saved }]
            : []),
        ...price.discounts
            .filter(({ amount }) => amount > 0)
            .map(({ code, amount, isShared }) => ({
                label:
                    code === multiClass?.code
                        ? `${multiClass.percent}% off ${multiClass.minimum} or more classes${isShared ? ' in your family' : ''}`
                        : `Code ${code}`,
                amount: -amount,
            })),
    ];
}

export const signedMoney = (amount: number): string =>
    amount < 0 ? `-${money(-amount)}` : amount === 0 ? 'Free' : money(amount);
