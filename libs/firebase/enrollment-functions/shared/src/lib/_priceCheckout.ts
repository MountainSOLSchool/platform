import {
    BuyXClassTypePercentDiscount,
    PayByCheckDiscount,
    checkDueOn,
} from '@sol/classes/domain';
import { CheckRepository } from '@sol/classes/enrollment/repository';
import { DiscountRepository } from '@sol/classes/repository';
import type {
    CheckoutChild,
    CheckoutPrice,
    PriceCheckoutRequest,
    PriceCheckoutResponse,
} from '@sol/ts/firebase/api-types';
import {
    _calculateEnrollmentCost,
    type CalculateEnrollmentCostResult,
} from './_calculateEnrollmentCost';

const MOST_CHILDREN = 10;
const MOST_CLASSES = 30;
const MOST_CODES = 5;

const cents = (amount: number) => Math.round(amount * 100) / 100;
const isId = (value: unknown): value is string =>
    typeof value === 'string' && /^[\w-]{1,100}$/.test(value);
const listOf = (value: unknown): Array<unknown> =>
    Array.isArray(value) ? value : [];
const unique = <T>(items: Array<T>): Array<T> => Array.from(new Set(items));

/** The request, or nothing if it isn't one the page would send. */
export function _readCheckout(data: unknown): PriceCheckoutRequest | undefined {
    const { children, discountCodes } = (data ?? {}) as Record<string, unknown>;
    const read = listOf(children).map(readChild);
    const checked = read.filter((child) => child !== undefined);
    const codes = unique(
        listOf(discountCodes).map((code) => String(code).trim())
    ).filter(Boolean);
    return checked.length > 0 &&
        checked.length === read.length &&
        checked.length <= MOST_CHILDREN &&
        unique(checked.map(({ childId }) => childId)).length ===
            checked.length &&
        codes.length <= MOST_CODES
        ? { children: checked, discountCodes: codes }
        : undefined;
}

function readChild(value: unknown): CheckoutChild | undefined {
    const { childId, classes } = (value ?? {}) as Record<string, unknown>;
    const read = listOf(classes).map((item) => {
        const { id, semesterId, optionIds, amount } = (item ?? {}) as Record<
            string,
            unknown
        >;
        const options = unique(listOf(optionIds));
        return isId(id) &&
            isId(semesterId) &&
            options.every(isId) &&
            (amount === undefined || typeof amount === 'number')
            ? {
                  id,
                  semesterId,
                  optionIds: options,
                  ...(amount !== undefined && { amount }),
              }
            : undefined;
    });
    const checked = read.filter((item) => item !== undefined);
    return isId(childId) &&
        checked.length > 0 &&
        checked.length === read.length &&
        checked.length <= MOST_CLASSES &&
        unique(checked.map(({ id }) => id)).length === checked.length
        ? { childId, classes: checked }
        : undefined;
}

/**
 * Prices each child on their own and adds them up, so each child's share is
 * exact, which refunds depend on. Bundles count one child's classes, because a
 * bundle is one child taking the whole set. A multi-class discount counts the
 * whole family's.
 */
export async function _priceCheckout({
    children,
    discountCodes,
}: PriceCheckoutRequest): Promise<PriceCheckoutResponse | { error: string }> {
    const multiClass = await DiscountRepository.getActiveMultiClass();
    const codes = unique([
        ...discountCodes,
        ...(multiClass?.code ? [multiClass.code] : []),
    ]);
    const costs: Array<CalculateEnrollmentCostResult> = [];
    for (const child of children) {
        const cost = await priceChild(child, codes);
        if ('error' in cost) return { error: cost.error };
        costs.push(cost);
    }
    const shared = findSharedDiscounts(costs);
    const priced: Array<CheckoutPrice> = [];
    for (const [index, child] of children.entries()) {
        const minimumMetFor = shared[index];
        const cost =
            minimumMetFor.length > 0
                ? await priceChild(child, codes, minimumMetFor)
                : costs[index];
        if ('error' in cost) return { error: cost.error };
        priced.push({
            total: cents(cost.finalTotal),
            originalTotal: cents(cost.originalTotal),
            discounts: cost.discountAmounts.map(({ code, amount }) => ({
                code,
                amount: cents(amount),
                ...(minimumMetFor.includes(code) && { isShared: true }),
            })),
        });
    }
    const total = cents(priced.reduce((sum, { total }) => sum + total, 0));
    const check = total > 0 ? await findCheck(children, costs) : undefined;
    return { total, children: priced, ...(check && { check }) };
}

/** Where to send a check, for a family with a code that lets them. */
async function findCheck(
    children: Array<CheckoutChild>,
    costs: Array<CalculateEnrollmentCostResult>
): Promise<PriceCheckoutResponse['check']> {
    const code = costs[0]?.discounts.find(
        (discount) => discount instanceof PayByCheckDiscount && discount.active
    )?.code;
    const instructions = code && (await CheckRepository.getInstructions());
    if (!instructions) return undefined;
    const starts = costs.flatMap(({ classes, classGroups }, index) =>
        [...classes, ...classGroups.flatMap((group) => group.classes)]
            .filter(({ id }) =>
                children[index].classes.some((taken) => taken.id === id)
            )
            .map(({ startMs }) => startMs)
    );
    return { ...instructions, code, dueOn: checkDueOn(starts) };
}

const priceChild = (
    { classes }: CheckoutChild,
    discountCodes: Array<string>,
    minimumMetFor?: Array<string>
) =>
    _calculateEnrollmentCost({
        selectedClasses: classes.map(({ id, semesterId, optionIds }) => ({
            id,
            semesterId,
            additionalOptionIds: optionIds,
        })),
        discountCodes,
        userCostsToClassIds: Object.fromEntries(
            classes.map(({ id, amount }) => [id, amount])
        ),
        minimumMetFor,
    });

/**
 * For each child, the multi-class discounts the family reached together. Each
 * child's place counts, so two in the same class are two. A child with nothing
 * eligible doesn't share in what the others reached.
 */
function findSharedDiscounts(
    costs: Array<CalculateEnrollmentCostResult>
): Array<Array<string>> {
    const discounts = (costs[0]?.discounts ?? []).filter(
        (discount) =>
            discount instanceof BuyXClassTypePercentDiscount && discount.active
    ) as Array<BuyXClassTypePercentDiscount>;
    const counts = discounts.map((discount) =>
        costs.map(({ classes, classGroups }) =>
            discount.countEligible({ classes, groups: classGroups })
        )
    );
    return costs.map((_, child) =>
        discounts
            .filter(({ minimum }, index) => {
                const ofEach = counts[index];
                const sharing = ofEach.filter((count) => count > 0).length;
                const ofFamily = ofEach.reduce((sum, count) => sum + count, 0);
                return ofEach[child] > 0 && sharing > 1 && ofFamily >= minimum;
            })
            .map(({ code }) => code)
    );
}
