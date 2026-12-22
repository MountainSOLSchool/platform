import { AuthUtility, Functions } from '@sol/firebase/functions';
import { FamilyRepository } from '@sol/student/family';
import type {
    SignPermissionsRequest,
    SignPermissionsResponse,
} from '@sol/ts/firebase/api-types';

/** One signature on every permission, for the parent's own children. */
export const signPermissions = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<SignPermissionsRequest>(async (request, response) => {
        const user = request.caller;
        const { name, childIds, permissions } = request.body.data ?? {};
        const result = await FamilyRepository.sign(
            user,
            await AuthUtility.getUserStudentIds(user),
            { name, childIds, permissions }
        );
        if (!result) {
            response.status(403).send();
            return;
        }
        // Problems are a 200, because callable errors don't carry details.
        const answer: SignPermissionsResponse =
            'problems' in result ? result : result.saved;
        response.send(answer);
    });
