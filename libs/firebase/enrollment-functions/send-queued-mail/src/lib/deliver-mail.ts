import {
    FieldValue,
    Timestamp,
    type DocumentData,
    type DocumentReference,
} from 'firebase-admin/firestore';
import type { SendMailOptions } from 'nodemailer';

/** How long a sender has to finish before its claim counts as abandoned. */
const LEASE_MS = 120_000;

type Details = Pick<SendMailOptions, 'from' | 'replyTo' | 'headers'>;

/** What code writes to `mail`. The extension only reads details at the top. */
interface QueuedMail extends Details {
    to?: string | Array<string>;
    message?: Details &
        Pick<
            SendMailOptions,
            'subject' | 'html' | 'text' | 'messageId' | 'attachments'
        >;
}

export interface MailTransport {
    /** Rejects when the mail server can't be reached or refuses the login. */
    verify(): Promise<unknown>;
    sendMail(mail: SendMailOptions): Promise<{
        messageId?: string;
        accepted?: Array<unknown>;
        rejected?: Array<unknown>;
        response?: string;
    }>;
}

/**
 * Sends one `mail` document, at most once.
 *
 * It follows the Trigger Email extension's steps: claim the document in a
 * transaction, send, then record `SUCCESS` or `ERROR`. Whoever claims first
 * sends, so both can run without a family getting two copies.
 *
 * It checks the mail server before claiming. If that throws, nothing has been
 * claimed or sent, so it's safe to try again.
 */
export async function deliverMail(
    ref: DocumentReference,
    transport: MailTransport,
    maySendTo: (address: string) => boolean
): Promise<'sent' | 'failed' | 'skipped' | 'held'> {
    const waiting = (await ref.get()).data();
    if (!isWaiting(waiting)) return 'skipped';
    if (!recipientsOf(waiting).every(maySendTo)) return 'held';

    await transport.verify();

    const mail = await claim(ref);
    if (!mail) return 'skipped';

    const finished = {
        'delivery.attempts': FieldValue.increment(1),
        'delivery.endTime': FieldValue.serverTimestamp(),
        'delivery.leaseExpireTime': null,
    };
    let info;
    try {
        info = await transport.sendMail(toMessage(mail));
    } catch (error) {
        // Not tried again: the server may have accepted it before failing, and
        // a second receipt is worse than a failure someone can see.
        await ref.update({
            ...finished,
            'delivery.state': 'ERROR',
            'delivery.error': String(error),
        });
        return 'failed';
    }

    // Outside the try, so a failed write never marks a sent mail as failed.
    await ref.update({
        ...finished,
        'delivery.state': 'SUCCESS',
        'delivery.error': null,
        'delivery.info': {
            messageId: info.messageId ?? null,
            accepted: info.accepted ?? [],
            rejected: info.rejected ?? [],
            response: info.response ?? null,
        },
    });
    return 'sent';
}

function toMessage(mail: QueuedMail): SendMailOptions {
    const to = recipientsOf(mail);
    if (to.length === 0) throw new Error('The mail has no recipient');
    const { message = {} } = mail;
    const from = mail.from ?? message.from;
    return {
        to,
        ...(from && { from }),
        replyTo: mail.replyTo ?? message.replyTo,
        headers: mail.headers ?? message.headers,
        messageId: message.messageId,
        subject: message.subject,
        html: message.html,
        text: message.text,
        attachments: message.attachments,
        disableFileAccess: true,
    };
}

const recipientsOf = ({ to }: QueuedMail): Array<string> =>
    [to ?? []]
        .flat()
        .flatMap((addresses) => addresses.split(','))
        .map((address) => address.trim())
        .filter(Boolean);

/** Not claimed yet: new, or queued by the extension but not started. */
function isWaiting(data: DocumentData | undefined): data is QueuedMail {
    if (!data) return false;
    const state = data['delivery']?.state;
    return state === undefined || state === 'PENDING' || state === 'RETRY';
}

function claim(ref: DocumentReference): Promise<QueuedMail | undefined> {
    return ref.firestore.runTransaction(async (transaction) => {
        const data = (await transaction.get(ref)).data();
        if (!isWaiting(data)) return undefined;
        transaction.update(ref, {
            'delivery.state': 'PROCESSING',
            'delivery.startTime':
                (data as DocumentData)['delivery']?.startTime ??
                Timestamp.now(),
            'delivery.leaseExpireTime': Timestamp.fromMillis(
                Date.now() + LEASE_MS
            ),
        });
        return data;
    });
}
