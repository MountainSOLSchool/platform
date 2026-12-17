import { DatabaseUtility } from '@sol/firebase/database';
import { FieldValue } from 'firebase-admin/firestore';

const COLLECTION = 'finance_overrides';

/**
 * Category corrections made on the Finance page, keyed by finance row id
 * (`<source>/<docId>`). Kept apart from the payment and enrollment records so
 * re-categorizing never edits family or payment data.
 */
export class FinanceOverrideRepository {
    private static get collection() {
        return DatabaseUtility.getDatabase().collection(COLLECTION);
    }

    private static docId(rowId: string): string {
        return rowId.replace(/\//g, '__');
    }

    static async getCategoryOverrides(
        rowIds: string[]
    ): Promise<Map<string, string>> {
        const overrides = new Map<string, string>();
        if (rowIds.length === 0) {
            return overrides;
        }
        const docs = await DatabaseUtility.getDatabase().getAll(
            ...rowIds.map((id) => this.collection.doc(this.docId(id)))
        );
        docs.forEach((doc, i) => {
            const categoryId = doc.data()?.['categoryId'];
            if (categoryId) {
                overrides.set(rowIds[i], categoryId);
            }
        });
        return overrides;
    }

    static async setCategory(
        rowId: string,
        categoryId: string,
        updatedBy: string
    ): Promise<void> {
        const ref = this.collection.doc(this.docId(rowId));
        if (!categoryId) {
            await ref.delete();
            return;
        }
        await ref.set({
            rowId,
            categoryId,
            updatedBy,
            updatedAt: FieldValue.serverTimestamp(),
        });
    }
}
