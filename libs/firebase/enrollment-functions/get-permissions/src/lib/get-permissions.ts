import { Functions } from '@sol/firebase/functions';
import {
    ARE_SUMMARIES_APPROVED,
    PermissionRepository,
} from '@sol/student/permissions';
import type { GetPermissionsResponse } from '@sol/ts/firebase/api-types';

/** The permissions a parent signs today, in full. */
export const getPermissions = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<void>(async (_request, response) => {
        const result: GetPermissionsResponse = {
            permissions: await PermissionRepository.getCurrent(),
            areSummariesApproved: ARE_SUMMARIES_APPROVED,
        };
        response.send(result);
    });
