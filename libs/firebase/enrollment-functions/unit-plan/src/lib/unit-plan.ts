import {
    changePlan,
    semesterOrder,
    type UnitPlan,
    type UnitPlanChange,
} from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import type {
    UnitPlanRequest,
    UnitPlanResponse,
} from '@sol/ts/firebase/api-types';

/** Which units staff plan to teach in which semester. Changes it when asked to. */
export const unitPlan = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<UnitPlanRequest | undefined>(async (request, response) => {
        const change = request.body.data?.change;
        if (change !== undefined && !isChange(change)) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const stored = db.doc('config/unitPlan');
        const plan = await db.runTransaction(async (transaction) => {
            const current: UnitPlan =
                (await transaction.get(stored)).get('by_semester') ?? {};
            if (!change) return current;
            const changed = changePlan(current, change);
            transaction.set(stored, { by_semester: changed });
            return changed;
        });

        const answer: UnitPlanResponse = { plan };
        response.send(answer);
    });

const isChange = (change: Partial<UnitPlanChange>): change is UnitPlanChange =>
    typeof change?.semesterId === 'string' &&
    semesterOrder(change.semesterId) !== undefined &&
    typeof change.unitId === 'string' &&
    /^[\w-]+$/.test(change.unitId) &&
    typeof change.isPlanned === 'boolean';
