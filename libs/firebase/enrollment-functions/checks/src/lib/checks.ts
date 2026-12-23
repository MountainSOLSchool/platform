import { Functions } from '@sol/firebase/functions';
import { getChecks } from './get-checks';
import { markCheckReceived } from './mark-check-received';
import { saveCheckInstructions } from './save-check-instructions';
import { sendCheckReminder } from './send-check-reminder';
import { undoCheckReceived } from './undo-check-received';

/** Everything the staff Checks page calls. */
export const checks = Functions.router({
    getChecks,
    markCheckReceived,
    undoCheckReceived,
    sendCheckReminder,
    saveCheckInstructions,
});
