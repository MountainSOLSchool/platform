import { Functions } from '@sol/firebase/functions';
import {
    _priceCheckout,
    _readCheckout,
} from '@sol/firebase/enrollment-functions/shared';
import type { PriceCheckoutRequest } from '@sol/ts/firebase/api-types';

/** What a family would pay. Nothing is charged, held or saved. */
export const priceCheckout = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<PriceCheckoutRequest>(async (request, response) => {
        const order = _readCheckout(request.body.data);
        const price = order && (await _priceCheckout(order));
        if (!price || 'error' in price) {
            response.status(400).send(price);
            return;
        }
        response.send(price);
    });
