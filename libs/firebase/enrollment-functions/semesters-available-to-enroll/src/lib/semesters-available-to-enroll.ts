import { _getSemestersAvailableToEnroll } from '@sol/firebase/enrollment-functions/shared';
import { Functions } from '@sol/firebase/functions';

export const semestersAvailableToEnroll = Functions.endpoint
    .publicAccess('Families browse classes before signing in.')
    .handle<
        | {
              ids: Array<string>;
          }
        | undefined
    >(async (_, response) => {
        const semesters = await _getSemestersAvailableToEnroll();

        response.send({
            semesters,
        });
    });
