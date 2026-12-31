import { Functions, Role } from '@sol/firebase/functions';
import { DatabaseUtility } from '@sol/firebase/database';
import { takesNobodyElse } from '@sol/classes/repository';
import { DocumentReference } from 'firebase-admin/firestore';

export interface AdminClass {
    id: string;
    name: string;
    description: string;
    classType: string;
    gradeRangeStart: number;
    gradeRangeEnd: number;
    cost: number;
    paymentRangeLowest?: number;
    paymentRangeHighest?: number;
    location: string;
    instructors: Array<{ id: string; firstName: string; lastName: string }>;
    weekday: string;
    dailyTimes: string;
    startDate: string;
    endDate: string;
    registrationEndDate: string;
    /** 0 when nobody set one. */
    minStudentSize: number;
    maxStudentSize: number;
    enrolledCount: number;
    studentIds: Array<string>;
    /** From the main unit list. Mallards and Mapaches have topics of their own. */
    unitIds: Array<string>;
    /** How many of them can be marked for a whole class, so no give-backs. */
    unitsToMark: number;
    /** Staff said so, which is different from not having chosen units yet. */
    teachesNoUnits: boolean;
    /** A Mallards or Mapaches class. */
    hasOwnTopics: boolean;
    /** Students who staff said didn't learn a unit here, by unit. */
    notLearned: Record<string, Array<string>>;
    /** The day (`yyyy-mm-dd`) staff finished marking them. */
    unitsMarkedOn?: string;
    live: boolean;
    pausedForEnrollment: boolean;
    forInformationOnly: boolean;
    thumbnailUrl?: string;
    additionalOptions?: Array<{
        id: string;
        description: string;
        cost: number;
    }>;
}

export interface GetClassesForAdminRequest {
    semesterId: string;
}

export interface GetClassesForAdminResponse {
    classes: AdminClass[];
}

/** Some old classes hold a blank instead of a unit. */
const mainUnits = (
    units: Array<DocumentReference | ''> = []
): Array<DocumentReference> =>
    units.filter(
        (unit): unit is DocumentReference =>
            !!unit && unit.parent.id === 'units'
    );

export const getClassesForAdmin = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<GetClassesForAdminRequest>(async (request, response) => {
        const { semesterId } = request.body.data;

        if (!semesterId) {
            response.status(400).send({ error: 'semesterId is required' });
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const classesSnapshot = await db
            .collection(`semesters/${semesterId}/classes`)
            .get();

        const unitRefs = new Map(
            classesSnapshot.docs
                .flatMap((doc) => mainUnits(doc.get('units')))
                .map((ref) => [ref.id, ref])
        );
        const units = unitRefs.size
            ? await db.getAll(...unitRefs.values())
            : [];
        const canBeMarked = new Set(
            units
                .filter((unit) => unit.exists && !unit.get('is_repeatable'))
                .map(({ id }) => id)
        );

        const classes: AdminClass[] = await Promise.all(
            classesSnapshot.docs.map(async (doc) => {
                const data = doc.data();

                // An old class holds one teacher instead of a list.
                const instructorRefs: DocumentReference[] = [
                    data.instructors ?? [],
                ].flat();
                const instructors = await Promise.all(
                    instructorRefs.map(async (ref) => {
                        const instructorDoc = await ref.get();
                        const instructorData = instructorDoc.data();
                        return {
                            id: instructorDoc.id,
                            firstName: instructorData?.first_name || '',
                            lastName: instructorData?.last_name || '',
                        };
                    })
                );

                const studentRefs =
                    (data.students as DocumentReference[]) || [];
                const unitIds = mainUnits(data.units).map(({ id }) => id);

                // Options live in the `additional_options` subcollection for
                // classes created/edited via the admin UI; fall back to the
                // legacy inline field for classes that predate that.
                const optionsSnapshot = await doc.ref
                    .collection('additional_options')
                    .get();
                const additionalOptions =
                    optionsSnapshot.docs.length > 0
                        ? optionsSnapshot.docs.map((optionDoc) => {
                              const option = optionDoc.data();
                              return {
                                  id: optionDoc.id,
                                  description: option.description,
                                  cost: option.cost,
                              };
                          })
                        : data.additional_options?.map(
                              (opt: {
                                  id: string;
                                  description: string;
                                  cost: number;
                              }) => ({
                                  id: opt.id,
                                  description: opt.description,
                                  cost: opt.cost,
                              })
                          );

                return {
                    id: doc.id,
                    name: data.name || '',
                    description: data.description || '',
                    classType: data.class_type || '',
                    gradeRangeStart: data.grade_range_start ?? 0,
                    gradeRangeEnd: data.grade_range_end ?? 12,
                    cost: Number(data.cost) || 0,
                    paymentRangeLowest: data.payment_range_lowest,
                    paymentRangeHighest: data.payment_range_highest,
                    location: data.location || '',
                    instructors,
                    weekday: data.weekday || '',
                    dailyTimes: data.daily_times || '',
                    startDate: data.start?.toDate?.()?.toISOString() || '',
                    endDate: data.end?.toDate?.()?.toISOString() || '',
                    registrationEndDate:
                        data.registration_end_date?.toDate?.()?.toISOString() ||
                        '',
                    minStudentSize: data.min_student_size || 0,
                    maxStudentSize: data.max_student_size || 0,
                    enrolledCount: studentRefs.length,
                    studentIds: studentRefs.map(({ id }) => id),
                    unitIds,
                    unitsToMark: unitIds.filter((id) => canBeMarked.has(id))
                        .length,
                    teachesNoUnits: data.teaches_no_units ?? false,
                    hasOwnTopics:
                        !!data.age_group ||
                        (data.units ?? []).filter(Boolean).length >
                            unitIds.length,
                    notLearned: data.units_not_learned ?? {},
                    unitsMarkedOn: data.units_marked_on,
                    live: data.live ?? false,
                    pausedForEnrollment: takesNobodyElse(data),
                    forInformationOnly: data.for_information_only ?? false,
                    thumbnailUrl: data.thumbnailUrl,
                    additionalOptions,
                };
            })
        );

        classes.sort((a, b) => a.name.localeCompare(b.name));

        response.send({ classes });
    });
