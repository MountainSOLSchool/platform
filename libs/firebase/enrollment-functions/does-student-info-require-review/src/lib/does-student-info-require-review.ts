import {
    _doesStudentInfoRequireReview,
    _mapStudentFormToStudentDbEntry,
} from '@sol/firebase/enrollment-functions/shared';
import { Functions } from '@sol/firebase/functions';

export const doesStudentInfoRequireReview = Functions.endpoint
    .restrictedToStudentFamily('studentId')
    .handle<{
        studentId: string;
    }>(async (request, response) => {
        const user = request.caller;

        const { studentId } = request.body.data;

        response.send({
            isOutOfDate: await _doesStudentInfoRequireReview(
                studentId,
                user.uid
            ),
        });
    });
