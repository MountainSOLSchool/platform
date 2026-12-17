import { Functions, Role } from '@sol/firebase/functions';
import { PaymentCategoryRepository } from '@sol/firebase/payments';
import type {
    PaymentCategoryInput,
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
} from '@sol/ts/firebase/api-types';

const ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_NAME_LENGTH = 100;
// Braintree custom field values are capped at 255 characters.
const MAX_DESCRIPTION_LENGTH = 255;

function validationError(inputs: unknown): string | undefined {
    if (!Array.isArray(inputs) || inputs.length === 0) {
        return 'At least one category is required.';
    }
    for (const c of inputs as Partial<PaymentCategoryInput>[]) {
        if (c.id !== undefined && !ID_PATTERN.test(String(c.id))) {
            return 'Invalid category id.';
        }
        if (typeof c.name !== 'string' || !c.name.trim()) {
            return 'Every category needs a name.';
        }
        if (c.name.trim().length > MAX_NAME_LENGTH) {
            return `Category names must be ${MAX_NAME_LENGTH} characters or fewer.`;
        }
        if (
            c.description != null &&
            (typeof c.description !== 'string' ||
                c.description.trim().length > MAX_DESCRIPTION_LENGTH)
        ) {
            return `Descriptions must be ${MAX_DESCRIPTION_LENGTH} characters or fewer.`;
        }
        if (
            typeof c.active !== 'boolean' ||
            typeof c.showOnPaymentForm !== 'boolean'
        ) {
            return 'Invalid category settings.';
        }
    }
    const names = (inputs as PaymentCategoryInput[]).map((c) =>
        c.name.trim().toLowerCase()
    );
    if (new Set(names).size !== names.length) {
        return 'Category names must be unique.';
    }
    return undefined;
}

export const savePaymentCategories = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<SavePaymentCategoriesRequest>(async (request, response) => {
        const inputs = request.body.data?.categories;
        const error = validationError(inputs);
        if (error) {
            response.status(400).send({ error });
            return;
        }
        const categories = await PaymentCategoryRepository.saveAll(inputs);
        response.send({ categories } satisfies SavePaymentCategoriesResponse);
    });
