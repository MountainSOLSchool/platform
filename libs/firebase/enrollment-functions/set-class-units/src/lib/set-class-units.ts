import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import type { SetClassUnitsRequest } from '@sol/ts/firebase/api-types';

/**
 * Says what a past class taught, when nobody did at the time. An empty list
 * means it taught no units. It never changes a class that already has some, as
 * the class form does that.
 */
export const setClassUnits = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<SetClassUnitsRequest>(async (request, response) => {
        const { semesterId, classId, unitIds } = request.body.data ?? {};
        if (
            !isId(semesterId) ||
            !isId(classId) ||
            !Array.isArray(unitIds) ||
            !unitIds.every(isId)
        ) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const classRef = db.doc(`semesters/${semesterId}/classes/${classId}`);
        const units = [...new Set(unitIds)].map((id) => db.doc(`units/${id}`));

        const status = await db.runTransaction(async (transaction) => {
            const [theClass, ...found] = await transaction.getAll(
                classRef,
                ...units
            );
            if (!found.every(({ exists }) => exists)) return 400;
            if (!theClass.exists) return 404;
            // Some old classes hold a blank instead of a unit.
            if ((theClass.get('units') ?? []).some(Boolean)) return 409;
            transaction.update(classRef, {
                units,
                teaches_no_units: units.length === 0,
            });
            return 200;
        });
        if (status !== 200) {
            response.status(status).send();
            return;
        }
        response.send({ success: true });
    });

const isId = (id: unknown): id is string =>
    typeof id === 'string' && /^[\w-]+$/.test(id);
