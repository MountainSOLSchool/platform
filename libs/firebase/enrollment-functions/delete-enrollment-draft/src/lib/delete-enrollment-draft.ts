import { Functions } from '@sol/firebase/functions';
import { _deleteEnrollmentDraft } from '@sol/firebase/enrollment-functions/shared';

export const deleteEnrollmentDraft = Functions.endpoint
    .signedIn()
    .handle(async (request, response) => {
        const user = request.caller;

        _deleteEnrollmentDraft(user.uid);

        response.send({
            success: true,
        });
    });
