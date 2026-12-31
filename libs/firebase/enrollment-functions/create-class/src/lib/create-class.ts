import { Functions, Role } from '@sol/firebase/functions';
import { DatabaseUtility } from '@sol/firebase/database';
import { validateClassForPublish } from '@sol/classes/domain';
import type {
    CreateClassRequest,
    CreateClassResponse,
} from '@sol/ts/firebase/api-types';
import { Timestamp } from 'firebase-admin/firestore';

export type { CreateClassRequest, CreateClassResponse };

export const createClass = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<CreateClassRequest>(async (request, response) => {
        const data = request.body.data;

        if (!data.semesterId) {
            response.status(400).send({ error: 'semesterId is required' });
            return;
        }

        // Full validation only required when publishing (live = true)
        if (data.live) {
            const validation = validateClassForPublish({
                semesterId: data.semesterId,
                name: data.name,
                classType: data.classType,
                startDate: data.startDate,
                endDate: data.endDate,
                registrationEndDate: data.registrationEndDate,
                weekday: data.weekday,
                dailyTimes: data.dailyTimes,
                location: data.location,
                instructorIds: data.instructorIds,
                unitIds: data.unitIds,
                teachesNoUnits: data.teachesNoUnits,
            });

            if (!validation.valid) {
                response.status(400).send({
                    error: 'Validation failed',
                    errors: validation.errors,
                });
                return;
            }
        }

        const db = DatabaseUtility.getDatabase();
        const classesCollection = db.collection(
            `semesters/${data.semesterId}/classes`
        );

        const docRef = await classesCollection.add(newClassDocument(data));

        if (data.additionalOptions && data.additionalOptions.length > 0) {
            const optionsCollection = docRef.collection('additional_options');
            for (const opt of data.additionalOptions) {
                await optionsCollection.doc(opt.id).set({
                    description: opt.description,
                    cost: opt.cost,
                    students: [],
                });
            }
        }

        const result: CreateClassResponse = {
            success: true,
            classId: docRef.id,
        };

        response.send(result);
    });

/** A new class as it's stored, except for its additional options. */
export function newClassDocument(
    data: CreateClassRequest
): Record<string, unknown> {
    const db = DatabaseUtility.getDatabase();
    const instructorRefs = (data.instructorIds ?? []).map((id) =>
        db.doc(`teachers/${id}`)
    );

    const classDoc: Record<string, unknown> = {
        name: data.name || '',
        description: data.description || '',
        class_type: data.classType || '',
        grade_range_start: data.gradeRangeStart ?? 0,
        grade_range_end: data.gradeRangeEnd ?? 12,
        cost: data.cost ?? 0,
        location: data.location || '',
        instructors: instructorRefs,
        weekday: data.weekday || '',
        daily_times: data.dailyTimes || '',
        live: data.live ?? false,
        paused_for_enrollment: data.pausedForEnrollment ?? false,
        for_information_only: data.forInformationOnly ?? false,
        teaches_no_units: data.teachesNoUnits ?? false,
        students: [],
        min_student_size: data.minStudentSize ?? 5,
        max_student_size: data.maxStudentSize ?? 12,
        thumbnailUrl: data.thumbnailUrl || '',
    };

    // Only set date fields if they have values
    if (data.startDate) {
        classDoc['start'] = Timestamp.fromDate(new Date(data.startDate));
    }
    if (data.endDate) {
        classDoc['end'] = Timestamp.fromDate(new Date(data.endDate));
    }
    if (data.registrationEndDate) {
        classDoc['registration_end_date'] = Timestamp.fromDate(
            new Date(data.registrationEndDate)
        );
    }

    if (data.paymentRangeLowest && data.paymentRangeHighest) {
        classDoc['payment_range_lowest'] = data.paymentRangeLowest;
        classDoc['payment_range_highest'] = data.paymentRangeHighest;
    }

    if (!data.teachesNoUnits && data.unitIds?.length) {
        const unitCollection = data.ageGroup
            ? `${data.ageGroup}_units`
            : 'units';
        classDoc['units'] = data.unitIds.map((id) =>
            db.doc(`${unitCollection}/${id}`)
        );
    }

    if (data.ageGroup) {
        classDoc['age_group'] = data.ageGroup;
    }
    return classDoc;
}
