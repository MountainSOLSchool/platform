import type { DocumentReference } from 'firebase-admin/firestore';

const SCHOOL = 'Mountain SOL School <info@mountainsol.org>';
const PREFIX = 'email-failed-';
const ALREADY_EXISTS = 6;

/** Queues an email to staff about one that failed, once for each. */
export async function alertStaff(failed: DocumentReference): Promise<void> {
    // An alert that fails would only fail again.
    if (failed.id.startsWith(PREFIX)) return;
    const mail = (await failed.get()).data();
    try {
        await failed.parent.doc(`${PREFIX}${failed.id}`).create({
            to: SCHOOL,
            message: {
                from: SCHOOL,
                subject: 'Action needed: an email may not have arrived',
                text: [
                    'We could not confirm that this email was sent. It will not be tried again, because it may have gone.',
                    `To: ${mail?.['to'] ?? 'nobody'}\nSubject: ${mail?.['message']?.subject ?? 'none'}`,
                    `Please check with them, and contact david@mountainsol.org if they need it sent again. Its number is ${failed.id}.`,
                ].join('\n\n'),
            },
        });
    } catch (error) {
        if ((error as { code?: unknown }).code !== ALREADY_EXISTS) throw error;
    }
}
