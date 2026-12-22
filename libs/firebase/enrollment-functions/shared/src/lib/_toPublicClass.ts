import { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';

/**
 * A class as anyone may see it. Fields are listed one by one, so something
 * added to a class, an instructor or an option stays private until it's added
 * here on purpose. Never add anything that identifies a student.
 */
export function _toPublicClass(semesterClass: SemesterClass): SemesterClass {
    return {
        id: semesterClass.id,
        semesterId: semesterClass.semesterId,
        title: semesterClass.title,
        description: semesterClass.description,
        classType: semesterClass.classType,
        startMs: semesterClass.startMs,
        endMs: semesterClass.endMs,
        registrationEndMs: semesterClass.registrationEndMs,
        weekday: semesterClass.weekday,
        dailyTimes: semesterClass.dailyTimes,
        gradeRangeStart: semesterClass.gradeRangeStart,
        gradeRangeEnd: semesterClass.gradeRangeEnd,
        location: semesterClass.location,
        thumbnailUrl: semesterClass.thumbnailUrl,
        cost: semesterClass.cost,
        paymentRange: semesterClass.paymentRange,
        enrolledCount: semesterClass.enrolledCount,
        live: semesterClass.live,
        pausedForEnrollment: semesterClass.pausedForEnrollment,
        forInformationOnly: semesterClass.forInformationOnly,
        unitIds: semesterClass.unitIds,
        instructors: semesterClass.instructors.map(
            ({ firstName, lastName }) => ({ firstName, lastName })
        ),
        additionalOptions: semesterClass.additionalOptions?.map(
            ({ id, description, cost }) => ({ id, description, cost })
        ),
    };
}

export function _toPublicGroup({
    id,
    name,
    cost,
    classes,
}: SemesterClassGroup): SemesterClassGroup {
    return { id, name, cost, classes: classes.map(_toPublicClass) };
}
