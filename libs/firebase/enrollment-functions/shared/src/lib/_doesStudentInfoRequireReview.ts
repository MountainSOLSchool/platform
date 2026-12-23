import { StudentRepository } from '@sol/student/repository';
import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';
import { SemesterEnrollment } from '@sol/classes/domain';

export async function _doesStudentInfoRequireReview(
    studentId: string,
    userId: string
): Promise<boolean> {
    const currentStudentDbEntry = await StudentRepository.get(studentId);

    if (!currentStudentDbEntry) {
        return false;
    }

    const userEnrollments =
        await ClassEnrollmentRepository.getCompletedEnrollmentsOfUser(userId);
    const [earliestStudentEnrollment] = userEnrollments
        .filter(
            (enrollment) => enrollment.studentId === currentStudentDbEntry.id
        )
        .sort((a, b) => a.timestamp._seconds - b.timestamp._seconds) as Array<
        SemesterEnrollment | undefined
    >;
    const earliestStudentEnrollmentTimestamp =
        earliestStudentEnrollment?.timestamp._seconds ?? 0;

    const twoYearsAgo = new Date();
    twoYearsAgo.setFullYear(twoYearsAgo.getFullYear() - 2);

    return currentStudentDbEntry.last_reviewed_student_info_timestamp
        ? new Date(currentStudentDbEntry.last_reviewed_student_info_timestamp) <
              twoYearsAgo
        : earliestStudentEnrollmentTimestamp < twoYearsAgo.getTime() / 1000;
}
