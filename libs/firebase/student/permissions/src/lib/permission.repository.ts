import { DatabaseUtility } from '@sol/firebase/database';
import type {
    PermissionDocument,
    PermissionId,
    PermissionVersion,
    PermissionWording,
} from '@sol/student/domain';
import { ARE_SUMMARIES_APPROVED, FIRST_WORDING } from './first-wording';
import { renderSignedCopy } from './signed-copy';

/** Kept forever, with the wording itself, so later edits can't change it. */
export interface Signature {
    userId: string;
    name: string;
    signedAt: string;
    /** Repeated from `children`, so they can be searched. */
    childIds: Array<string>;
    children: Array<{ id: string; firstName: string; lastName: string }>;
    documents: Array<PermissionDocument>;
}

type Transaction = FirebaseFirestore.Transaction;

/**
 * Wording is in `permissions/{id}/versions/{version}`, from version 2 on;
 * signatures are in `signatures`. Neither is ever changed.
 */
export class PermissionRepository {
    /** As parents see it, and sign it. */
    static async getCurrent(
        transaction?: Transaction
    ): Promise<Array<PermissionDocument>> {
        return await Promise.all(
            FIRST_WORDING.map(async (first) => {
                const latest = this.versionsRef(first.id)
                    .orderBy('version', 'desc')
                    .limit(1);
                const { docs } = await (transaction
                    ? transaction.get(latest)
                    : latest.get());
                if (docs.length === 0) return asShown(first);
                const { version, title, summary, text, publishedAt } =
                    docs[0].data() as PermissionDocument;
                return asShown({
                    id: first.id,
                    version,
                    title,
                    summary,
                    text,
                    publishedAt,
                });
            })
        );
    }

    /** Nothing comes back when `replaces` isn't the current version. */
    static async publish(
        replaces: PermissionVersion,
        wording: PermissionWording,
        publishedBy: string
    ): Promise<PermissionDocument | undefined> {
        return await this.database.runTransaction(async (transaction) => {
            const current = await this.getCurrent(transaction);
            if (!current.some(isSameVersion(replaces))) return undefined;
            const document: PermissionDocument = {
                // Kept out now, so approving the others can't reveal it.
                ...asShown(wording),
                id: replaces.id,
                version: replaces.version + 1,
                publishedAt: new Date().toISOString(),
            };
            transaction.create(
                this.versionsRef(document.id).doc(`${document.version}`),
                { ...document, publishedBy }
            );
            return document;
        });
    }

    /** Records a signature, and emails a copy when there's an address. */
    static addSignature(
        transaction: Transaction,
        signature: Signature,
        email: string | undefined
    ): void {
        transaction.create(this.signaturesRef().doc(), {
            ...signature,
            ...(email && { email }),
        });
        if (!email) return;
        const from = 'Mountain SOL School <info@mountainsol.org>';
        transaction.create(this.database.collection('mail').doc(), {
            to: email,
            message: {
                from,
                replyTo: from,
                headers: { 'Auto-Submitted': 'auto-generated' },
                ...renderSignedCopy(signature),
            },
        });
    }

    static async getLatestSignature(
        childId: string
    ): Promise<Signature | undefined> {
        const { docs } = await this.signaturesRef()
            .where('childIds', 'array-contains', childId)
            .get();
        return docs
            .map((doc) => doc.data() as Signature)
            .sort((a, b) => b.signedAt.localeCompare(a.signedAt))[0];
    }

    private static versionsRef(id: PermissionId) {
        return this.database
            .collection('permissions')
            .doc(id)
            .collection('versions');
    }

    private static signaturesRef() {
        return this.database.collection('signatures');
    }

    private static get database() {
        return DatabaseUtility.getDatabase();
    }
}

const isSameVersion =
    (a: PermissionVersion) =>
    (b: PermissionVersion): boolean =>
        a.id === b.id && a.version === b.version;

const asShown = <T extends PermissionWording>(wording: T): T =>
    ARE_SUMMARIES_APPROVED ? wording : { ...wording, summary: [] };
