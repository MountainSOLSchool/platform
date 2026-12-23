import { createHash } from 'node:crypto';
import { DatabaseUtility } from '@sol/firebase/database';
import type { BrowserErrorReport } from '@sol/ts/firebase/api-types';

const FROM = 'Mountain SOL School <info@mountainsol.org>';
const TO = 'david@mountainsol.org';
/** Anyone can send a report, so nobody can fill the inbox with them. */
export const MOST_EMAILS_A_DAY = 10;

/** Emails once a day about each problem. The logs have every report. */
export async function emailAboutError(
    { message, page, places }: BrowserErrorReport,
    browser: string,
    now = new Date()
): Promise<void> {
    const day = now.toISOString().slice(0, 10);
    const problem = createHash('sha256')
        .update(`${page} ${message}`)
        .digest('hex')
        .slice(0, 16);
    const database = DatabaseUtility.getDatabase();
    const mail = database
        .collection('mail')
        .doc(`browser-error-${day}-${problem}`);
    const sentToday = database.collection('browser_error_emails').doc(day);

    await database.runTransaction(async (transaction) => {
        const [existing, counter] = await transaction.getAll(mail, sentToday);
        const sent: number = counter.data()?.['sent'] ?? 0;
        if (existing.exists || sent >= MOST_EMAILS_A_DAY) return;
        transaction.set(sentToday, { sent: sent + 1 });
        transaction.create(mail, {
            to: TO,
            message: {
                from: FROM,
                subject: `A page broke: ${page}`,
                text: [
                    `Something went wrong in a visitor's browser on ${page}.`,
                    `Error: ${message}`,
                    `Where: ${places.join(', ') || 'unknown'}\nBrowser: ${browser}`,
                    "Quoted text, addresses and numbers are taken out, in case they're personal. You'll get at most one email a day about the same problem.",
                    ...(sent + 1 === MOST_EMAILS_A_DAY
                        ? [
                              'This is the last one today, whatever else breaks. The logs of reportBrowserError have the rest.',
                          ]
                        : []),
                ].join('\n\n'),
            },
        });
    });
}
