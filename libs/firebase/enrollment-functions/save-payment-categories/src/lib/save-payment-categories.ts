import { Functions, Role } from '@sol/firebase/functions';
import { PaymentCategoryRepository } from '@sol/firebase/payments';
import type {
    SavePaymentCategoriesRequest,
    SavePaymentCategoriesResponse,
} from '@sol/ts/firebase/api-types';

export const savePaymentCategories = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<SavePaymentCategoriesRequest>(async (request, response) => {
        const inputs = request.body.data?.categories;
        if (!Array.isArray(inputs) || inputs.some((c) => !c.name?.trim())) {
            response
                .status(400)
                .send({ error: 'Every category needs a name.' });
            return;
        }
        const names = inputs.map((c) => c.name.trim().toLowerCase());
        if (new Set(names).size !== names.length) {
            response
                .status(400)
                .send({ error: 'Category names must be unique.' });
            return;
        }
        const categories = await PaymentCategoryRepository.saveAll(inputs);
        response.send({ categories } satisfies SavePaymentCategoriesResponse);
    });
