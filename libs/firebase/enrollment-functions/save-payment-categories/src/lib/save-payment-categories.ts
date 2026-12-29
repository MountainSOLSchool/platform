import { Functions, Role } from '@sol/firebase/functions';
import { PaymentCategoryRepository } from '@sol/firebase/payments';
import { PAYMENT_CATEGORY_ID_PATTERN } from '@sol/payments/domain';
import type {
    PaymentCategoryInput,
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
} from '@sol/ts/firebase/api-types';

const MAX_NAME_LENGTH = 100;
// Braintree custom field values are capped at 255 characters.
const MAX_DESCRIPTION_LENGTH = 255;

type Parsed =
    | { ok: true; categories: PaymentCategoryInput[] }
    | { ok: false; error: string };

function parseCategories(inputs: unknown): Parsed {
    const fail = (error: string): Parsed => ({ ok: false, error });
    if (!Array.isArray(inputs) || inputs.length === 0) {
        return fail('At least one category is required.');
    }
    for (const c of inputs as Partial<
        Record<keyof PaymentCategoryInput, unknown>
    >[]) {
        // The Firebase client sends a new category's missing id as null
        if (
            c.id != null &&
            (typeof c.id !== 'string' ||
                !PAYMENT_CATEGORY_ID_PATTERN.test(c.id))
        ) {
            return fail('Invalid category id.');
        }
        if (typeof c.name !== 'string' || !c.name.trim()) {
            return fail('Every category needs a name.');
        }
        if (c.name.trim().length > MAX_NAME_LENGTH) {
            return fail(
                `Category names must be ${MAX_NAME_LENGTH} characters or fewer.`
            );
        }
        if (
            c.description != null &&
            (typeof c.description !== 'string' ||
                c.description.trim().length > MAX_DESCRIPTION_LENGTH)
        ) {
            return fail(
                `Descriptions must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`
            );
        }
        if (
            typeof c.active !== 'boolean' ||
            typeof c.showOnPaymentForm !== 'boolean'
        ) {
            return fail('Invalid category settings.');
        }
    }
    const categories = inputs as PaymentCategoryInput[];
    const names = categories.map((c) => c.name.trim().toLowerCase());
    if (new Set(names).size !== names.length) {
        return fail('Category names must be unique.');
    }
    return { ok: true, categories };
}

export const savePaymentCategories = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<SavePaymentCategoriesRequest>(async (request, response) => {
        const parsed = parseCategories(request.body.data?.categories);
        if (!parsed.ok) {
            response.status(400).send({ error: parsed.error });
            return;
        }
        const categories = await PaymentCategoryRepository.saveAll(
            parsed.categories
        );
        response.send({ categories } satisfies SavePaymentCategoriesResponse);
    });
