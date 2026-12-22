import { Functions } from '@sol/firebase/functions';
import { PaymentCategoryRepository } from '@sol/firebase/payments';
import type { GetPaymentCategoriesResponse } from '@sol/ts/firebase/api-types';

// Public: the Make Payment form needs the list before sign-in.
export const getPaymentCategories = Functions.endpoint
    .publicAccess('The payment form needs the list before sign-in.')
    .handle<void>(async (_request, response) => {
        const categories = await PaymentCategoryRepository.getAll();
        response.send({ categories } satisfies GetPaymentCategoriesResponse);
    });
