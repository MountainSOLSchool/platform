import { AuthUtility, Functions } from '@sol/firebase/functions';
import { FamilyRepository } from '@sol/student/family';
import type { SaveFamilyProgressRequest } from '@sol/ts/firebase/api-types';

/**
 * Remember who's going, what the parent has confirmed, and what's typed but
 * not saved, so the signed-in parent
 * can carry on later or on another device.
 */
export const saveFamilyProgress = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<SaveFamilyProgressRequest>(async (request, response) => {
        const user = request.caller;
        const isSaved = await FamilyRepository.saveProgress(
            user.uid,
            await AuthUtility.getUserStudentIds(user),
            request.body.data ?? {}
        );
        if (!isSaved) {
            response.status(400).send();
            return;
        }
        response.send({ success: true });
    });
