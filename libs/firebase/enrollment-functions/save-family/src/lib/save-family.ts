import { AuthUtility, Functions } from '@sol/firebase/functions';
import { FamilyRepository } from '@sol/student/family';
import type {
    SaveFamilyRequest,
    SaveFamilyResponse,
} from '@sol/ts/firebase/api-types';

/**
 * Save some of the signed-in parent's shared details, and copy them to each
 * child who shares them. Always the parent's own children: there is no family
 * or account id to pass in.
 */
export const saveFamily = Functions.endpoint.handle<SaveFamilyRequest>(
    async (request, response) => {
        const user = await AuthUtility.getUserFromRequest(request, response);
        if (!user) {
            // getUserFromRequest already sent a 403.
            return;
        }
        const { changes, alsoUpdate = {}, screen } = request.body.data ?? {};
        const studentIds = await AuthUtility.getUserStudentIds(user);
        const isAllowed = Object.values(alsoUpdate ?? {}).every(
            (ids: unknown) =>
                Array.isArray(ids) && ids.every((id) => studentIds.includes(id))
        );
        if (!isAllowed) {
            response.status(403).send();
            return;
        }
        const result = await FamilyRepository.save(user.uid, studentIds, {
            changes,
            alsoUpdate: alsoUpdate ?? {},
            screen,
        });
        if ('problems' in result) {
            // A 200, because callable errors don't carry details to the page.
            const refused: SaveFamilyResponse = result;
            response.send(refused);
            return;
        }
        const saved: SaveFamilyResponse = result.saved;
        response.send(saved);
    }
);
