import { AuthUtility, Functions, Role } from '@sol/firebase/functions';
import {
    FinanceOverrideRepository,
    PaymentCategoryRepository,
} from '@sol/firebase/payments';
import type {
    SetTransactionCategoryRequest,
    SetTransactionCategoryResponse,
} from '@sol/ts/firebase/api-types';

const ROW_ID_PATTERN =
    /^(payment|donation_venmo|enrollment|braintree)\/[A-Za-z0-9_-]{1,128}$/;

export const setTransactionCategory = Functions.endpoint
    .restrictedToRoles(Role.Finance)
    .handle<SetTransactionCategoryRequest>(async (request, response) => {
        const { id, categoryId } = request.body.data ?? {};
        if (typeof id !== 'string' || !ROW_ID_PATTERN.test(id)) {
            response.status(400).send({ error: 'Invalid transaction.' });
            return;
        }
        if (typeof categoryId !== 'string') {
            response.status(400).send({ error: 'Invalid category.' });
            return;
        }
        if (categoryId && !(await PaymentCategoryRepository.get(categoryId))) {
            response.status(400).send({ error: 'Unknown category.' });
            return;
        }
        const user = await AuthUtility.getUserFromRequest(request, response);
        if (!user) {
            return;
        }
        await FinanceOverrideRepository.setCategory(
            id,
            categoryId,
            user.email ?? user.uid
        );
        response.send({
            success: true,
        } satisfies SetTransactionCategoryResponse);
    });
