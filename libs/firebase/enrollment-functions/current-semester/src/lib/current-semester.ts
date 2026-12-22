import { _toPublicClass } from '@sol/firebase/enrollment-functions/shared';
import { Functions } from '@sol/firebase/functions';

import { Semester } from '@sol/firebase/classes/semester';

export const currentSemester = Functions.endpoint
    .publicAccess('Families browse classes before signing in.')
    .handle<
        | {
              ids: Array<string>;
          }
        | undefined
    >(async (request, response) => {
        const semesterClasses = Semester.active().classes;
        const classes = await (request.body.data
            ? semesterClasses.getMany(request.body.data.ids)
            : semesterClasses.getAll());

        response.send({ classes: classes.map(_toPublicClass) });
    });
