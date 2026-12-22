import { DatabaseUtility } from '@sol/firebase/database';
import type { UnfinishedCheckout } from './find-unfinished-checkouts';

const SCHOOL = 'Mountain SOL School <info@mountainsol.org>';
const ALREADY_EXISTS = 6;

/** Emails staff once about each problem, however often it's found. */
export async function alertStaff(
    checkout: UnfinishedCheckout,
    transactionId: string | undefined
): Promise<void> {
    const problem =
        checkout.stoppedAt === 'classes'
            ? 'classes'
            : transactionId
              ? 'paid'
              : 'unpaid';
    const { subject, whatHappened, whatToDo } = describe(
        checkout,
        problem,
        transactionId
    );
    const started = checkout.startedAt.toLocaleString('en-US', {
        timeZone: 'America/New_York',
        dateStyle: 'medium',
        timeStyle: 'short',
    });
    try {
        await DatabaseUtility.getDatabase()
            .collection('mail')
            .doc(`checkout-alert-${problem}-${checkout.id}`)
            .create({
                to: SCHOOL,
                message: {
                    from: SCHOOL,
                    subject,
                    text: [
                        whatHappened,
                        whatToDo,
                        `Family: ${checkout.email}\nStarted: ${started} Eastern\nCheckout: ${checkout.id}`,
                        `Enrollments: ${process.env['PORTAL_URL']}/admin/enrollments`,
                    ].join('\n\n'),
                },
            });
    } catch (error) {
        if ((error as { code?: unknown }).code !== ALREADY_EXISTS) throw error;
    }
}

function describe(
    { total }: UnfinishedCheckout,
    problem: 'paid' | 'unpaid' | 'classes',
    transactionId: string | undefined
) {
    switch (problem) {
        case 'paid':
            return {
                subject: 'Action needed: a family paid but may not be enrolled',
                whatHappened:
                    'Braintree has a payment for this checkout, but the enrollment was never finished.',
                whatToDo: `Check whether they are enrolled. If not, enroll them or refund Braintree transaction ${transactionId}.`,
            };
        case 'unpaid':
            return {
                subject: 'An enrollment stopped before it was finished',
                whatHappened:
                    total > 0
                        ? 'Braintree has no payment for this checkout, so the family was not charged.'
                        : 'This enrollment was free, so nothing was charged.',
                whatToDo:
                    'Check whether they enrolled on another try. If not, they may need help.',
            };
        case 'classes':
            return {
                subject:
                    'Action needed: an enrolled child may be missing from a class',
                whatHappened:
                    'This enrollment was saved, but adding the child to every class did not finish.',
                whatToDo:
                    'Compare the enrollment with the class rosters, and add the child where they are missing.',
            };
    }
}
