import { Functions, NewEnrollmentUtility } from '@sol/firebase/functions';
import type { GetNewEnrollmentStatusResponse } from '@sol/ts/firebase/api-types';

export const getNewEnrollmentStatus = Functions.endpoint
    .publicAccess('Only says whether the new enrollment is switched on.')
    .handle<void>(async (_request, response) => {
        const status: GetNewEnrollmentStatusResponse = {
            isOpen: await NewEnrollmentUtility.isOpen(),
        };
        response.send(status);
    });
