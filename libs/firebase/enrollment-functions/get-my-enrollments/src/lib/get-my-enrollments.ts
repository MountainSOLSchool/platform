import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';
import type { SemesterClass } from '@sol/classes/domain';
import {
    _getClasses,
    _getSemestersAvailableToEnroll,
} from '@sol/firebase/enrollment-functions/shared';
import { Functions } from '@sol/firebase/functions';
import { describeEnrollments } from './describe-enrollments';

/** The caller's own enrollments, by child and by payment. */
export const getMyEnrollments = Functions.endpoint
    .signedIn()
    .handle(async (request, response) => {
        const [enrollments, semesters] = await Promise.all([
            ClassEnrollmentRepository.getAllOfUser(request.caller.uid),
            _getSemestersAvailableToEnroll(),
        ]);
        response.send(
            describeEnrollments(
                enrollments,
                await findClasses(
                    enrollments.flatMap((enrollment) =>
                        'classes' in enrollment ? enrollment.classes : []
                    )
                ),
                semesters.map(({ id }) => id)
            )
        );
    });

/** A class can be deleted after someone enrolled, so each may be missing. */
async function findClasses(
    refs: Array<{ id: string; semesterId: string }>
): Promise<Map<string, SemesterClass>> {
    const unique = new Map(
        refs.map((ref) => [`${ref.semesterId}/${ref.id}`, ref])
    );
    const found = await Promise.all(
        [...unique].map(async ([key, ref]) => {
            try {
                const [aClass] = Object.values(await _getClasses([ref])).flat();
                return [key, aClass] as const;
            } catch {
                return [key, undefined] as const;
            }
        })
    );
    return new Map(
        found.filter(
            // Looking up a deleted class gives one without a title.
            (entry): entry is [string, SemesterClass] => !!entry[1]?.title
        )
    );
}
