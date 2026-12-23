import { Functions } from '@sol/firebase/functions';
import { FamilyRepository } from '@sol/student/family';
import type { RemoveChildRequest } from '@sol/ts/firebase/api-types';

/** Take back a child the signed-in parent added but hasn't enrolled. */
export const removeChild = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<RemoveChildRequest>(async (request, response) => {
        const user = request.caller;
        const { childId } = request.body.data ?? {};
        const isRemoved =
            typeof childId === 'string' &&
            /^\w+$/.test(childId) &&
            (await FamilyRepository.removeNewChild(user.uid, childId));
        if (!isRemoved) {
            response.status(403).send();
            return;
        }
        response.send({ success: true });
    });
