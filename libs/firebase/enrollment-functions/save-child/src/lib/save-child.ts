import { AuthUtility, Functions } from '@sol/firebase/functions';
import { FamilyRepository } from '@sol/student/family';
import type {
    SaveChildRequest,
    SaveChildResponse,
} from '@sol/ts/firebase/api-types';

/**
 * Save some of one child's details, or add a child. The child has to be the
 * signed-in parent's own.
 */
export const saveChild = Functions.endpoint.handle<SaveChildRequest>(
    async (request, response) => {
        const user = await AuthUtility.getUserFromRequest(request, response);
        if (!user) {
            // getUserFromRequest already sent a 403.
            return;
        }
        const { childId, changes, screen } = request.body.data ?? {};
        const result = await FamilyRepository.saveChild(
            user.uid,
            await AuthUtility.getUserStudentIds(user),
            { childId, changes, screen }
        );
        if (!result) {
            response.status(403).send();
            return;
        }
        // Problems are a 200, because callable errors don't carry details.
        const answer: SaveChildResponse =
            'problems' in result ? result : result.saved;
        response.send(answer);
    }
);
