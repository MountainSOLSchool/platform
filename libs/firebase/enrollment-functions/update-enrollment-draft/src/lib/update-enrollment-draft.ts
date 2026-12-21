import { Functions } from '@sol/firebase/functions';
import { Enrollment } from '@sol/student/domain';
import { DatabaseUtility } from '@sol/firebase/database';

export const updateEnrollmentDraft = Functions.endpoint
    .restrictedToStudentFamily('student.id', { allowNewStudent: true })
    .handle<Partial<Enrollment>>(async (request, response) => {
        const user = request.caller;

        const enrollmentDraft = request.body.data;

        const draftDoc = DatabaseUtility.getDatabase()
            .collection('enrollment_draft')
            .doc(user.uid);

        const doesDocExist = (await draftDoc.get()).exists;
        if (!doesDocExist) {
            await draftDoc.set(enrollmentDraft);
        } else {
            await draftDoc.update(enrollmentDraft);
        }

        response.send({ success: true });
    });
