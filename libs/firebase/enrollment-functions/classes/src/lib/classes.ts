import { SemesterClass } from '@sol/classes/domain';
import { Semester } from '@sol/firebase/classes/semester';
import {
    _getClasses,
    _toPublicClass,
} from '@sol/firebase/enrollment-functions/shared';
import { AuthUtility, Functions, Role } from '@sol/firebase/functions';

export const classes = Functions.endpoint
    .publicAccess('Families browse classes before signing in.')
    .handle<
        | {
              query:
                  | Array<{ id: string; semesterId: string }>
                  | { semesterId: string };
          }
        | undefined
    >(async (request, response) => {
        const query = request.body.data?.query;
        // The student portal records completed units for everyone in a class.
        const caller = await AuthUtility.getCaller(request);
        const isAdmin =
            !!caller && (await AuthUtility.hasRole(caller.uid, Role.Admin));
        const visible = (found: Array<SemesterClass>) =>
            found.map((aClass) => ({
                ..._toPublicClass(aClass),
                ...(isAdmin && { studentIds: aClass.studentIds }),
            }));

        if (Array.isArray(query)) {
            const bySemester = Object.entries(await _getClasses(query));
            response.send({
                classes: Object.fromEntries(
                    bySemester.map(([id, found]) => [id, visible(found)])
                ),
            });
            return;
        }
        const semester = query
            ? Semester.of(query.semesterId)
            : Semester.active();
        response.send({ classes: visible(await semester.classes.getAll()) });
    });
