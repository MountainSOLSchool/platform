import type { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';

type AdditionalOption = NonNullable<SemesterClass['additionalOptions']>[number];

export type PublicSemesterClass = Omit<
    SemesterClass,
    'studentIds' | 'additionalOptions'
> & {
    additionalOptions?: Array<Omit<AdditionalOption, 'studentsIds'>>;
};

export type PublicSemesterClassGroup = Omit<SemesterClassGroup, 'classes'> & {
    classes: Array<PublicSemesterClass>;
};

/**
 * What anyone may see about a class. Fields are listed one by one so that a
 * field added to a class or teacher record stays private until it's added here.
 */
export function _toPublicClass(theClass: SemesterClass): PublicSemesterClass {
    return {
        id: theClass.id,
        semesterId: theClass.semesterId,
        title: theClass.title,
        description: theClass.description,
        classType: theClass.classType,
        startMs: theClass.startMs,
        endMs: theClass.endMs,
        registrationEndMs: theClass.registrationEndMs,
        weekday: theClass.weekday,
        dailyTimes: theClass.dailyTimes,
        location: theClass.location,
        gradeRangeStart: theClass.gradeRangeStart,
        gradeRangeEnd: theClass.gradeRangeEnd,
        cost: theClass.cost,
        paymentRange: theClass.paymentRange,
        thumbnailUrl: theClass.thumbnailUrl,
        enrolledCount: theClass.enrolledCount,
        live: theClass.live,
        pausedForEnrollment: theClass.pausedForEnrollment,
        forInformationOnly: theClass.forInformationOnly,
        unitIds: theClass.unitIds,
        instructors: theClass.instructors.map(({ firstName, lastName }) => ({
            firstName,
            lastName,
        })),
        additionalOptions: theClass.additionalOptions?.map(
            ({ id, description, cost }) => ({ id, description, cost })
        ),
    };
}

export function _toPublicClassGroup(
    group: SemesterClassGroup
): PublicSemesterClassGroup {
    return {
        id: group.id,
        name: group.name,
        cost: group.cost,
        classes: group.classes.map(_toPublicClass),
    };
}
