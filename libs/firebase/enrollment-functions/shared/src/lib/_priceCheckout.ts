import { DiscountRepository } from '@sol/classes/repository';
import type {
    CheckoutChild,
    CheckoutPrice,
    PriceCheckoutRequest,
    PriceCheckoutResponse,
} from '@sol/ts/firebase/api-types';
import { _calculateEnrollmentCost } from './_calculateEnrollmentCost';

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
 * Prices each child on their own and adds them up, so bundles and multi-class
 * discounts count one child's classes, never a brother's or sister's. That
 * also keeps each child's share exact, which refunds depend on.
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
    const priced: Array<CheckoutPrice> = [];
    for (const { classes } of children) {
        const cost = await _calculateEnrollmentCost({
            selectedClasses: classes.map(({ id, semesterId, optionIds }) => ({
                id,
                semesterId,
                additionalOptionIds: optionIds,
            })),
            discountCodes: codes,
            userCostsToClassIds: Object.fromEntries(
                classes.map(({ id, amount }) => [id, amount])
            ),
        });
        if ('error' in cost) return { error: cost.error };
        priced.push({
            total: cents(cost.finalTotal),
            originalTotal: cents(cost.originalTotal),
            discounts: cost.discountAmounts.map(({ code, amount }) => ({
                code,
                amount: cents(amount),
            })),
        });
    }
    return {
        total: cents(priced.reduce((sum, { total }) => sum + total, 0)),
        children: priced,
    };
}
