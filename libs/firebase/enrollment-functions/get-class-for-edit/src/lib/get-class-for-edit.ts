import { Functions, Role } from '@sol/firebase/functions';
import { DatabaseUtility } from '@sol/firebase/database';
import { DocumentReference } from 'firebase-admin/firestore';

export interface GetClassForEditRequest {
    semesterId: string;
    classId: string;
}

export interface ClassForEdit {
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
    instructorIds: string[];
    weekday: string;
    dailyTimes: string;
    startDate: string;
    endDate: string;
    registrationEndDate: string;
    minStudentSize: number;
    maxStudentSize: number;
    live: boolean;
    pausedForEnrollment: boolean;
    forInformationOnly: boolean;
    thumbnailUrl?: string;
    unitIds?: string[];
    teachesNoUnits: boolean;
    ageGroup?: string;
    additionalOptions?: Array<{
        id: string;
        description: string;
        cost: number;
    }>;
}

export interface GetClassForEditResponse {
    class: ClassForEdit;
}

export const getClassForEdit = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<GetClassForEditRequest>(async (request, response) => {
        const { semesterId, classId } = request.body.data;

        if (!semesterId) {
            response.status(400).send({ error: 'semesterId is required' });
            return;
        }

        if (!classId) {
            response.status(400).send({ error: 'classId is required' });
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const classDoc = await db
            .doc(`semesters/${semesterId}/classes/${classId}`)
            .get();

        if (!classDoc.exists) {
            response.status(404).send({ error: 'Class not found' });
            return;
        }

        const data = classDoc.data()!;

        // An old class holds one teacher instead of a list.
        const instructorRefs: DocumentReference[] = [
            data.instructors ?? [],
        ].flat();
        const instructorIds = instructorRefs.map((ref) => ref.id);

        const unitRefs = (data.units as DocumentReference[]) || [];
        // Fall 2023 classes hold a blank instead of a unit.
        const unitIds = unitRefs.filter(Boolean).map((ref) => ref.id);

        // Options live in the `additional_options` subcollection for classes
        // created/edited via the admin UI; fall back to the legacy inline field
        // for classes that predate that. Reading only the inline field here
        // loaded the edit form with no options, and saving then wiped them.
        const optionsSnapshot = await db
            .collection(
                `semesters/${semesterId}/classes/${classId}/additional_options`
            )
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

        const classForEdit: ClassForEdit = {
            id: classDoc.id,
            name: data.name || '',
            description: data.description || '',
            classType: data.class_type || '',
            gradeRangeStart: data.grade_range_start ?? 0,
            gradeRangeEnd: data.grade_range_end ?? 12,
            cost: Number(data.cost) || 0,
            paymentRangeLowest: data.payment_range_lowest ?? undefined,
            paymentRangeHighest: data.payment_range_highest ?? undefined,
            location: data.location || '',
            instructorIds,
            weekday: data.weekday || '',
            dailyTimes: data.daily_times || '',
            startDate: data.start?.toDate?.()?.toISOString() || '',
            endDate: data.end?.toDate?.()?.toISOString() || '',
            registrationEndDate:
                data.registration_end_date?.toDate?.()?.toISOString() || '',
            minStudentSize: data.min_student_size ?? 5,
            maxStudentSize: data.max_student_size ?? 12,
            live: data.live ?? false,
            pausedForEnrollment: data.paused_for_enrollment ?? false,
            forInformationOnly: data.for_information_only ?? false,
            thumbnailUrl: data.thumbnailUrl,
            unitIds: unitIds.length > 0 ? unitIds : undefined,
            teachesNoUnits: data.teaches_no_units ?? false,
            ageGroup: data.age_group || undefined,
            additionalOptions,
        };

        response.send({ class: classForEdit });
    });
