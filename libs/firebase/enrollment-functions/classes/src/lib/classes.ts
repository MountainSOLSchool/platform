import { AuthUtility, Functions, Role } from '@sol/firebase/functions';
import { SemesterClass } from '@sol/classes/domain';
import { Semester } from '@sol/firebase/classes/semester';
import {
    _getClasses,
    _toPublicClass,
} from '@sol/firebase/enrollment-functions/shared';

const isAdmin = async (
    request: Parameters<typeof AuthUtility.getCaller>[0]
) => {
    const caller = await AuthUtility.getCaller(request);
    return !!caller && (await AuthUtility.hasRole(caller.uid, Role.Admin));
};

const toPublicClasses = (
    classes: Array<SemesterClass> | Record<string, Array<SemesterClass>>
) =>
    Array.isArray(classes)
        ? classes.map(_toPublicClass)
        : Object.fromEntries(
              Object.entries(classes).map(([semesterId, semesterClasses]) => [
                  semesterId,
                  semesterClasses.map(_toPublicClass),
              ])
          );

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
        const classes = query
            ? 'semesterId' in query
                ? await Semester.of(query.semesterId).classes.getAll()
                : await _getClasses(query)
            : await Semester.active().classes.getAll();

        // The student portal's unit update tool needs each class's student IDs.
        response.send({
            classes: (await isAdmin(request))
                ? classes
                : toPublicClasses(classes),
        });
    });
