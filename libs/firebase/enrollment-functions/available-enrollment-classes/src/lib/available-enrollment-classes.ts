import {
    _getCategorizedClasses,
    _getSemestersAvailableToEnroll,
    _toPublicClass,
    _toPublicClassGroup,
} from '@sol/firebase/enrollment-functions/shared';
import { Functions } from '@sol/firebase/functions';

export const availableEnrollmentClasses = Functions.endpoint
    .publicAccess('Families browse classes before signing in.')
    .handle(async (_, response) => {
        const semesters = await _getSemestersAvailableToEnroll();

        const categorizedClassesBySemester = await Promise.all(
            semesters.map(async (semester) => {
                const { classesNotInGroups: classes, groups } =
                    await _getCategorizedClasses(semester.id, {
                        onlyOpenForRegistration: true,
                    });
                return [
                    semester.id,
                    {
                        classes: classes.map(_toPublicClass),
                        groups: groups.map(_toPublicClassGroup),
                    },
                ] as const;
            })
        ).then((entries) => Object.fromEntries(entries));

        response.send(categorizedClassesBySemester);
    });
