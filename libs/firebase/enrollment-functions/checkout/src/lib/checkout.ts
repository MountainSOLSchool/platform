import { AuthUtility, Functions } from '@sol/firebase/functions';
import {
    _priceCheckout,
    _readCheckout,
} from '@sol/firebase/enrollment-functions/shared';
import { Braintree } from '@sol/payments/braintree';
import type { CheckoutRequest } from '@sol/ts/firebase/api-types';
import { CheckoutRepository } from './checkout.repository';
import { refused, Till } from './till';

/**
 * One payment for several children, and an enrollment for each. In order:
 * reserve the family's one place in line, charge, then save everything
 * together. If saving fails the charge is cancelled.
 */
export const checkout = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .takesPayment('checkout')
    .usingSecrets(...Braintree.SECRET_NAMES)
    .usingStrings(...Braintree.STRING_NAMES)
    .handle<CheckoutRequest>(async (request, response, secrets, strings) => {
        const { checkoutId, expectedTotal, isByCheck, paymentMethod } =
            request.body.data ?? {};
        const order = _readCheckout(request.body.data);
        const price = order && (await _priceCheckout(order));
        if (
            !order ||
            !price ||
            'error' in price ||
            typeof checkoutId !== 'string' ||
            !/^[\w-]{10,60}$/.test(checkoutId) ||
            // With another price expected, `begin` explains that instead.
            (price.total > 0 &&
                price.total === expectedTotal &&
                !isByCheck &&
                !price.check &&
                !paymentMethod?.nonce)
        ) {
            response.status(400).send();
            return;
        }

        const user = request.caller;
        const studentIds = await AuthUtility.getUserStudentIds(user);
        const till = new Till(
            user,
            studentIds,
            new Braintree(secrets, strings)
        );
        const begin = () =>
            CheckoutRepository.begin(user, studentIds, {
                checkoutId,
                expectedTotal,
                isByCheck: isByCheck === true,
                order,
                price,
            });

        let start = await begin();
        if (start.status === 'stuck') {
            const settled = await till.settle(start.checkoutId);
            if (settled) {
                response.send(settled);
                return;
            }
            start = await begin();
        }
        switch (start.status) {
            case 'notTheirs':
                response.status(403).send();
                return;
            case 'answered':
                response.send(start.answer);
                return;
            case 'stuck':
                response.send(refused({ reason: 'unsure' }));
                return;
            case 'ready':
                response.send(
                    price.total > 0 && !price.check && paymentMethod
                        ? await till.charge(
                              checkoutId,
                              price.total,
                              start.email,
                              paymentMethod
                          )
                        : await till.save(checkoutId)
                );
        }
    });
