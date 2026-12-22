import { AuthUtility, Functions } from '@sol/firebase/functions';
import { Braintree } from '@sol/payments/braintree';

export const paymentToken = Functions.endpoint
    .publicAccess(
        'Donors and guests pay without an account; saved cards need a caller.'
    )
    .withAppCheck('paymentToken')
    .usingSecrets(...Braintree.SECRET_NAMES)
    .usingStrings(...Braintree.STRING_NAMES)
    .handle<{
        anonymous?: boolean;
    }>(async (request, response, secrets, strings) => {
        const { anonymous = false } = request.body.data || {};

        const braintree = new Braintree(secrets, strings);

        if (anonymous) {
            const token = await braintree.getAnonymousClientToken();
            response.send(token);
            return;
        }

        const user = await AuthUtility.getCaller(request);
        if (!user) {
            response.status(403).send();
            return;
        }

        const token = await braintree.getClientToken(user);
        response.send(token);
    });
