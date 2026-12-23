import { DatabaseUtility } from '@sol/firebase/database';
import { Functions } from '@sol/firebase/functions';
import {
    LONGEST_ENROLLMENT_COMMENT,
    type SendEnrollmentCommentRequest,
    type SendEnrollmentCommentResponse,
} from '@sol/ts/firebase/api-types';

const SCHOOL = 'Mountain SOL School <info@mountainsol.org>';
const MOST_PER_DAY = 3;
const ALREADY_EXISTS = 6;

/** What a parent says made enrolling hard, emailed to staff. */
export const sendEnrollmentComment = Functions.endpoint
    .signedIn()
    .partOfNewEnrollment()
    .handle<SendEnrollmentCommentRequest>(async (request, response) => {
        const { uid, email } = request.caller;
        const score = request.body.data?.score;
        const comment = cleaned(request.body.data?.comment);
        if (
            !Number.isInteger(score) ||
            score < 1 ||
            score > 7 ||
            !comment ||
            comment.length > LONGEST_ENROLLMENT_COMMENT
        ) {
            response.status(400).send();
            return;
        }
        // Anyone can make an account, but only families get to write to staff.
        if (!(await hasEnrolled(uid))) {
            response.status(403).send();
            return;
        }
        const answer: SendEnrollmentCommentResponse = {
            isSent: await emailStaff(uid, {
                to: SCHOOL,
                message: {
                    from: SCHOOL,
                    ...(email && { replyTo: email }),
                    subject: 'A parent said what made enrolling hard',
                    // Plain text, so nothing they typed can act as HTML.
                    text: [
                        `How easy was it? ${score} out of 7 (1 is very hard, 7 is very easy).`,
                        comment,
                        `From: ${email ?? 'an account without an email'}. Replying to this email writes to them.`,
                    ].join('\n\n'),
                },
            }),
        };
        response.send(answer);
    });

/** Keeps line breaks, but no other invisible control characters. */
const cleaned = (comment: unknown): string =>
    typeof comment === 'string'
        ? comment.replace(/[^\P{Cc}\n]/gu, ' ').trim()
        : '';

async function hasEnrolled(uid: string): Promise<boolean> {
    const { empty } = await DatabaseUtility.getDatabase()
        .collection('enrollment')
        .where('userId', '==', uid)
        .limit(1)
        .get();
    return !empty;
}

/**
 * The emails are numbered per person and day, which is also the limit. The day
 * is UTC, so it starts over in the evening here.
 */
async function emailStaff(uid: string, mail: object): Promise<boolean> {
    const day = new Date().toISOString().slice(0, 10);
    const emails = DatabaseUtility.getDatabase().collection('mail');
    for (let number = 1; number <= MOST_PER_DAY; number++) {
        try {
            await emails
                .doc(`enrollment-comment-${uid}-${day}-${number}`)
                .create(mail);
            return true;
        } catch (error) {
            if ((error as { code?: unknown }).code !== ALREADY_EXISTS)
                throw error;
        }
    }
    return false;
}
