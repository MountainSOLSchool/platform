import { Functions } from '@sol/firebase/functions';
import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';

export const enrollments = Functions.endpoint
    .signedIn()
    .handle(async (request, response) => {
        const enrollments =
            await ClassEnrollmentRepository.getCompletedEnrollmentsOfUser(
                request.caller.uid
            );

        response.send(enrollments);
    });
