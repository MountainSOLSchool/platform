import { DatabaseUtility } from '@sol/firebase/database';
import { Functions } from '@sol/firebase/functions';
import type { RegisterSlingshotGroupResponse } from '@sol/ts/firebase/api-types';
import { readGroup } from './read-group';
import { sendToForm } from './send-to-form';

/** Far more than ever sign up, so nobody can fill the school's list. */
export const MOST_A_DAY = 30;
const PRODUCTION = 'mountain-sol-platform';

export const registerSlingshotGroup = Functions.endpoint
    .publicAccess('Teachers register a class without a Mountain SOL account.')
    .handle<unknown>(async (request, response) => {
        const group = readGroup(request.body?.data);
        if (!group) {
            response.status(400).send();
            return;
        }
        if (!(await isUnderLimit())) {
            console.warn(
                `Slingshot registration turned away: over ${MOST_A_DAY} today`
            );
            response.status(429).send();
            return;
        }
        const wasSent =
            process.env['GCLOUD_PROJECT'] === PRODUCTION &&
            process.env['FUNCTIONS_EMULATOR'] !== 'true';
        if (wasSent) await sendToForm(group);
        const result: RegisterSlingshotGroupResponse = { wasSent };
        response.send(result);
    });

async function isUnderLimit(): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    const database = DatabaseUtility.getDatabase();
    const today = database.collection('slingshot_group_counts').doc(day);
    return database.runTransaction(async (transaction) => {
        const count: number =
            (await transaction.get(today)).data()?.['count'] ?? 0;
        if (count >= MOST_A_DAY) return false;
        transaction.set(today, { count: count + 1 });
        return true;
    });
}
