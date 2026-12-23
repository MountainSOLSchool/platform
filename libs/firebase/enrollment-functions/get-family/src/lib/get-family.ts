import { AuthUtility, Functions } from '@sol/firebase/functions';
import { FamilyRepository } from '@sol/student/family';
import type { GetFamilyResponse } from '@sol/ts/firebase/api-types';

/** The signed-in parent's shared family details, and their children. */
export const getFamily = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<void>(async (request, response) => {
        const user = request.caller;
        const result: GetFamilyResponse = await FamilyRepository.get(
            user.uid,
            await AuthUtility.getUserStudentIds(user)
        );
        response.send(result);
    });
