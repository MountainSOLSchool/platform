import { DiscountRepository } from '@sol/classes/repository';
import { Functions } from '@sol/firebase/functions';
import type { GetActiveMultiClassDiscountResponse } from '@sol/ts/firebase/api-types';

export const getActiveMultiClassDiscount = Functions.endpoint
    .publicAccess('Advertised to families before sign-in.')
    .handle(async (_request, response) => {
        const result: GetActiveMultiClassDiscountResponse = {
            discount: (await DiscountRepository.getActiveMultiClass()) ?? null,
        };
        response.send(result);
    });
