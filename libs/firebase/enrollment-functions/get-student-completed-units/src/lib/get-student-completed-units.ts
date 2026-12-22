import {
    StudentRepository,
    StudentUnitLinkRepository,
} from '@sol/student/repository';
import { Functions } from '@sol/firebase/functions';

/**
 * Public: families open and share this page without signing in. `studentId` is
 * the last part of the page's address, which is a private link ID. A student's
 * real ID opens nothing.
 */
export const getStudentCompletedUnits = Functions.endpoint
    .publicAccess(
        'Families share this page by private link; it shows only a first name and units.'
    )
    .handle<{
        studentId: string;
    }>(async (request, response) => {
        const linkId = request.body.data?.studentId;

        if (typeof linkId !== 'string' || !/^[\w-]+$/.test(linkId)) {
            response.status(404).send();
            return;
        }

        const studentId = await StudentUnitLinkRepository.getStudentId(linkId);
        const student = studentId
            ? await StudentRepository.get(studentId)
            : undefined;

        if (!student?.first_name) {
            response.status(404).send();
            return;
        }
        response.send({
            student: {
                name: student.first_name,
                completed_units: student.completed_units?.map(
                    (item) => ('unit' in item ? item.unit.id : item.id)
                ),
            },
        });
    });
