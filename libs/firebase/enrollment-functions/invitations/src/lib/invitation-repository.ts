import { DatabaseUtility } from '@sol/firebase/database';
import type { SentInvitation } from '@sol/ts/firebase/api-types';
import { FieldValue } from 'firebase-admin/firestore';

const SENT = 'sent_invitations';
const LEFT_OUT = 'mailing_lists/left_out_of_invitations';

/** Only the last invitation for each semester is kept. */
export class InvitationRepository {
    static async getSent(): Promise<Array<SentInvitation>> {
        const { docs } = await this.database.collection(SENT).get();
        return docs.map((doc) => doc.data() as SentInvitation);
    }

    static async markSent(invitation: SentInvitation): Promise<void> {
        await this.database
            .collection(SENT)
            .doc(invitation.semesterId)
            .set(invitation);
    }

    static async undoSent(semesterId: string): Promise<void> {
        await this.database.collection(SENT).doc(semesterId).delete();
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
