import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import type { StudentDbEntry } from '@sol/student/domain';
import type { AllCompletedUnitsResponse } from '@sol/ts/firebase/api-types';

/** What every student has completed, for staff to compare them at once. */
export const allCompletedUnits = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle(async (_, response) => {
        const { docs } = await DatabaseUtility.getDatabase()
            .collection('students')
            .select('completed_units')
            .get();

        const answer: AllCompletedUnitsResponse = {
            students: docs.flatMap((student) => {
                const units: NonNullable<StudentDbEntry['completed_units']> =
                    student.get('completed_units') ?? [];
                return units.length
                    ? [
                          {
                              studentId: student.id,
                              unitIds: [
                                  ...new Set(
                                      units.map((item) =>
                                          'unit' in item
                                              ? item.unit.id
                                              : item.id
                                      )
                                  ),
                              ],
                          },
                      ]
                    : [];
            }),
        };
        response.send(answer);
    });
