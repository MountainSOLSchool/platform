import { DatabaseUtility } from '@sol/firebase/database';
import { Functions } from '@sol/firebase/functions';

export const loadEnrollmentDraft = Functions.endpoint
    .signedIn()
    .handle(async (request, response) => {
        const user = request.caller;

        const draftDoc = DatabaseUtility.getDatabase()
            .collection('enrollment_draft')
            .doc(user.uid);

        const doesDocExist = (await draftDoc.get()).exists;

        const draft = doesDocExist ? (await draftDoc.get()).data() : undefined;

        response.send({
            draft,
        });
    });
