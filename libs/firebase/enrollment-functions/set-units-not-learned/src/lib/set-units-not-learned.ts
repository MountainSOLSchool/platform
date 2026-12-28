import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import type { SetUnitsNotLearnedRequest } from '@sol/ts/firebase/api-types';
import { type DocumentReference, FieldValue } from 'firebase-admin/firestore';

/** A student is in far fewer classes that teach the same unit. */
const MAX_CLASSES = 50;

/**
 * Remembers that a student didn't learn a unit from classes that taught it, so
 * it isn't suggested again, or forgets it. The answer is kept on the class: a
 * later class that teaches the unit can still suggest it. Answers stay if the
 * student or unit is taken off the class, and then nothing reads them.
 */
export const setUnitsNotLearned = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<SetUnitsNotLearnedRequest>(async (request, response) => {
        const data = request.body.data;
        if (!isValid(data)) {
            response.status(400).send();
            return;
        }
        const { studentId, unitId, classes, isNotLearned } = data;

        const db = DatabaseUtility.getDatabase();
        const isSaved = await db.runTransaction(async (transaction) => {
            const found = await transaction.getAll(
                ...classes.map(({ semesterId, classId }) =>
                    db.doc(`semesters/${semesterId}/classes/${classId}`)
                )
            );
            const has = (
                refs: Array<DocumentReference | ''> = [],
                id: string
            ) => refs.some((ref) => ref && ref.id === id);
            if (
                !found.every(
                    (c) =>
                        c.exists &&
                        has(c.get('students'), studentId) &&
                        has(c.get('units'), unitId)
                )
            ) {
                return false;
            }
            found.forEach(({ ref }) =>
                transaction.update(ref, {
                    [`units_not_learned.${unitId}`]: isNotLearned
                        ? FieldValue.arrayUnion(studentId)
                        : FieldValue.arrayRemove(studentId),
                })
            );
            return true;
        });

        if (!isSaved) {
            response.status(400).send();
            return;
        }
        response.send({ success: true });
    });

/** Also safe as part of a field's name. */
const isId = (id: unknown): id is string =>
    typeof id === 'string' && /^[\w-]+$/.test(id);

const isValid = (
    data: SetUnitsNotLearnedRequest | undefined
): data is SetUnitsNotLearnedRequest =>
    !!data &&
    isId(data.studentId) &&
    isId(data.unitId) &&
    typeof data.isNotLearned === 'boolean' &&
    Array.isArray(data.classes) &&
    data.classes.length > 0 &&
    data.classes.length <= MAX_CLASSES &&
    data.classes.every((c) => isId(c?.semesterId) && isId(c?.classId));
