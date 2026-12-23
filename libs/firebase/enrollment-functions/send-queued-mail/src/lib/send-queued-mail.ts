import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { defineJsonSecret, defineString } from 'firebase-functions/params';
import { alertStaff } from './alert-staff';
import { deliverMail, type MailTransport } from './deliver-mail';

const SCHOOL = 'Mountain SOL School <info@mountainsol.org>';

/** Both halves of the Amazon SES login, so one new version replaces the key. */
const SMTP_LOGIN = defineJsonSecret<{ user: string; password: string }>(
    'SMTP_LOGIN'
);

/** `anyone` in production. Elsewhere, the one address that may be emailed. */
const EMAIL_RECIPIENTS = defineString('EMAIL_RECIPIENTS');

let transport: Promise<MailTransport> | undefined;

/** Loaded on first use, because every function shares this bundle. */
function mailServer(): Promise<MailTransport> {
    transport ??= import('nodemailer').then(({ createTransport }) => {
        const { user, password } = SMTP_LOGIN.value();
        return createTransport(
            {
                host: 'email-smtp.us-east-1.amazonaws.com',
                port: 465,
                secure: true,
                auth: { user, pass: password },
                // Well inside the function's own limit, so a server that hangs
                // is recorded as an error.
                connectionTimeout: 15_000,
                greetingTimeout: 15_000,
                socketTimeout: 30_000,
            },
            { from: SCHOOL }
        );
    });
    return transport;
}

/**
 * Sends every email that code queues in `mail`. It logs ids and outcomes only,
 * never who an email was to or what it said.
 */
export const sendQueuedMail = onDocumentCreated(
    {
        document: 'mail/{mailId}',
        secrets: [SMTP_LOGIN],
        timeoutSeconds: 90,
        // For when the mail server can't be reached: tries for up to a day.
        retry: true,
        concurrency: 5,
    },
    async (event) => {
        if (!event.data || process.env['FUNCTIONS_EMULATOR'] === 'true') return;

        const allowed = EMAIL_RECIPIENTS.value();
        const result = await deliverMail(
            event.data.ref,
            await mailServer(),
            (address) => allowed === 'anyone' || address === allowed
        );
        const log = result === 'failed' ? console.error : console.info;
        log(`[sendQueuedMail] mail/${event.params.mailId}: ${result}`);
        if (result === 'failed') await alertStaff(event.data.ref);
    }
);
