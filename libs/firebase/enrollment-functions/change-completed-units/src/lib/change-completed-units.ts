import { schoolDay } from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import type {
    ChangeCompletedUnitsRequest,
    ChangeCompletedUnitsResponse,
    CompletedUnitsChange,
} from '@sol/ts/firebase/api-types';
import type { StudentDbEntry } from '@sol/student/domain';
import { FieldValue } from 'firebase-admin/firestore';

/** Firestore changes at most 500 documents at once. Classes are far smaller. */
const MAX_STUDENTS = 200;

/**
 * Adds or removes a few units for many students at once, such as a whole class.
 * Unlike `updateCompletedUnits` it leaves everything else a student has alone.
 * Either every student changes or none does.
 */
export const changeCompletedUnits = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<ChangeCompletedUnitsRequest>(async (request, response) => {
        const { changes, markedClass } = request.body.data ?? {};
        if (
            !isValid(changes, !!markedClass) ||
            (markedClass && !isMarkedClass(markedClass))
        ) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const students = changes.map(({ studentId }) =>
            db.doc(`students/${studentId}`)
        );
        const units = [
            ...new Set(
                changes.flatMap(({ add, remove }) => [...add, ...remove])
            ),
        ].map((id) => db.doc(`units/${id}`));
        const classes = markedClass
            ? [
                  db.doc(
                      `semesters/${markedClass.semesterId}/classes/${markedClass.classId}`
                  ),
              ]
            : [];

        const applied = await db.runTransaction(async (transaction) => {
            const found = await transaction.getAll(
                ...students,
                ...units,
                ...classes
            );
            const studentDocs = found.slice(0, students.length);
            const unitDocs = found.slice(
                students.length,
                students.length + units.length
            );
            // Give-back units count toward one path, so they're recorded one by one.
            if (
                !found.every(({ exists }) => exists) ||
                unitDocs.some((unit) => unit.get('is_repeatable'))
            ) {
                return undefined;
            }

            classes.forEach((ref) =>
                transaction.update(ref, {
                    units_marked_on: markedClass?.isMarked
                        ? schoolDay(Date.now())
                        : FieldValue.delete(),
                })
            );
            return studentDocs.map((student, i): CompletedUnitsChange => {
                const has = learnedUnitIds(student.get('completed_units'));
                const add = changes[i].add.filter((id) => !has.has(id));
                const remove = changes[i].remove.filter((id) => has.has(id));
                const refs = (ids: Array<string>) =>
                    ids.map((id) => db.doc(`units/${id}`));
                if (add.length) {
                    transaction.update(student.ref, {
                        completed_units: FieldValue.arrayUnion(...refs(add)),
                    });
                }
                if (remove.length) {
                    transaction.update(student.ref, {
                        completed_units: FieldValue.arrayRemove(
                            ...refs(remove)
                        ),
                    });
                }
                return { studentId: student.id, add, remove };
            });
        });

        if (!applied) {
            response.status(400).send();
            return;
        }
        const answer: ChangeCompletedUnitsResponse = { applied };
        response.send(answer);
    });

/** Give-backs are stored with a date and a path, so they don't count here. */
const learnedUnitIds = (
    stored: StudentDbEntry['completed_units'] = []
): Set<string> =>
    new Set(stored.flatMap((unit) => ('unit' in unit ? [] : [unit.id])));

const isId = (id: unknown): id is string =>
    typeof id === 'string' && /^[\w-]+$/.test(id);

const isIds = (ids: unknown): ids is Array<string> =>
    Array.isArray(ids) && ids.every(isId);

const isMarkedClass = (
    markedClass: NonNullable<ChangeCompletedUnitsRequest['markedClass']>
): boolean =>
    isId(markedClass.semesterId) &&
    isId(markedClass.classId) &&
    typeof markedClass.isMarked === 'boolean';

function isValid(
    changes: unknown,
    canBeEmpty: boolean
): changes is Array<CompletedUnitsChange> {
    return (
        Array.isArray(changes) &&
        (canBeEmpty || changes.length > 0) &&
        changes.length <= MAX_STUDENTS &&
        changes.every(
            (change) =>
                isId(change?.studentId) &&
                isIds(change.add) &&
                isIds(change.remove) &&
                !change.add.some((id: string) => change.remove.includes(id))
        ) &&
        new Set(changes.map(({ studentId }) => studentId)).size ===
            changes.length
    );
}
