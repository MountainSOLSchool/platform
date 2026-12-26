import { CheckRepository } from '@sol/classes/enrollment/repository';
import { Functions, Role } from '@sol/firebase/functions';
import type { CheckRequest } from '@sol/ts/firebase/api-types';
import { readCheckoutId } from './read-request';

export const undoCheckReceived = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<CheckRequest>(async (request, response) => {
        const checkoutId = readCheckoutId(request.body.data?.checkoutId);
        if (!checkoutId) {
            response.status(400).send();
            return;
        }
        const { uid, email } = request.caller;
        response.send(
            await CheckRepository.undoReceived(checkoutId, email ?? uid)
        );
    });
