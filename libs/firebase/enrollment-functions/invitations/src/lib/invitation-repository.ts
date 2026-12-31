import { DatabaseUtility } from '@sol/firebase/database';
import type {
    OutreachProgress,
    SentInvitation,
} from '@sol/ts/firebase/api-types';
import { FieldValue } from 'firebase-admin/firestore';

const SENT = 'sent_invitations';
const PROGRESS = 'outreach_progress';
const LEFT_OUT = 'mailing_lists/left_out_of_invitations';

type Invited = Pick<SentInvitation, 'semesterId' | 'fromSemesterId'>;

/** Only the last invitation from and to the same semesters is kept. */
export class InvitationRepository {
    static async getSent(): Promise<Array<SentInvitation>> {
        const { docs } = await this.database.collection(SENT).get();
        return docs.map((doc) => doc.data() as SentInvitation);
    }

    static async markSent(invitation: SentInvitation): Promise<void> {
        await this.database
            .collection(SENT)
            .doc(sentId(invitation))
            .set(invitation);
    }

    static async undoSent(invited: Invited): Promise<void> {
        await this.database.collection(SENT).doc(sentId(invited)).delete();
    }

    static async getProgress(): Promise<Array<OutreachProgress>> {
        const { docs } = await this.database.collection(PROGRESS).get();
        return docs.map((doc) => doc.data() as OutreachProgress);
    }

    static async saveProgress(progress: OutreachProgress): Promise<void> {
        await this.database
            .collection(PROGRESS)
            .doc(progress.taskId)
            .set(progress);
    }

    static async getLeftOut(): Promise<Array<string>> {
        const doc = await this.database.doc(LEFT_OUT).get();
        return doc.get('emails') ?? [];
    }

    static async leaveOut(email: string, isLeftOut: boolean): Promise<void> {
        await this.database.doc(LEFT_OUT).set(
            {
                emails: isLeftOut
                    ? FieldValue.arrayUnion(email)
                    : FieldValue.arrayRemove(email),
            },
            { merge: true }
        );
    }

    private static get database() {
        return DatabaseUtility.getDatabase();
    }
}

const sentId = ({ semesterId, fromSemesterId }: Invited): string =>
    [semesterId, fromSemesterId].filter(Boolean).join('.from.');
