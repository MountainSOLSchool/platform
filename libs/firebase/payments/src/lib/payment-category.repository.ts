import { DatabaseUtility } from '@sol/firebase/database';
import type {
    PaymentCategory,
    PaymentCategoryInput,
} from '@sol/ts/firebase/api-types';
import {
    DEFAULT_PAYMENT_CATEGORIES,
    PAYMENT_CATEGORY_ID_PATTERN,
} from '@sol/payments/domain';

const COLLECTION = 'payment_categories';

export class PaymentCategoryRepository {
    private static get collection() {
        return DatabaseUtility.getDatabase().collection(COLLECTION);
    }

    /**
     * Seeds the default categories the first time the collection is read.
     * Concurrent first reads may both seed; that's harmless because the
     * writes use fixed ids and identical data.
     */
    static async getAll(): Promise<PaymentCategory[]> {
        const snapshot = await this.collection.get();
        if (snapshot.empty) {
            const batch = DatabaseUtility.getDatabase().batch();
            for (const { id, ...data } of DEFAULT_PAYMENT_CATEGORIES) {
                batch.set(this.collection.doc(id), data);
            }
            await batch.commit();
            return [...DEFAULT_PAYMENT_CATEGORIES];
        }
        return snapshot.docs
            .map((doc) => this.fromDoc(doc.id, doc.data()))
            .sort((a, b) => a.order - b.order);
    }

    static async get(id: unknown): Promise<PaymentCategory | undefined> {
        if (typeof id !== 'string' || !PAYMENT_CATEGORY_ID_PATTERN.test(id)) {
            return undefined;
        }
        const doc = await this.collection.doc(id).get();
        if (doc.exists) {
            return this.fromDoc(doc.id, doc.data() ?? {});
        }
        return DEFAULT_PAYMENT_CATEGORIES.find((c) => c.id === id);
    }

    /**
     * Upserts the given categories in the given order. Categories are never
     * deleted (past payments reference them): any left out of `inputs` keep
     * their data and move to the end.
     */
    static async saveAll(
        inputs: PaymentCategoryInput[]
    ): Promise<PaymentCategory[]> {
        const existing = new Map((await this.getAll()).map((c) => [c.id, c]));
        const batch = DatabaseUtility.getDatabase().batch();
        inputs.forEach((input, index) => {
            const ref = input.id
                ? this.collection.doc(input.id)
                : this.collection.doc();
            const system = existing.get(ref.id)?.system ?? false;
            batch.set(ref, {
                name: input.name.trim(),
                description: input.description?.trim() || null,
                active: system ? true : input.active,
                order: index,
                showOnPaymentForm: input.showOnPaymentForm,
                system,
            });
        });
        const savedIds = new Set(inputs.map((c) => c.id).filter(Boolean));
        [...existing.values()]
            .filter((c) => !savedIds.has(c.id))
            .forEach((c, i) =>
                batch.update(this.collection.doc(c.id), {
                    order: inputs.length + i,
                })
            );
        await batch.commit();
        return this.getAll();
    }

    private static fromDoc(
        id: string,
        data: Record<string, unknown>
    ): PaymentCategory {
        return {
            id,
            name: String(data['name'] ?? id),
            description: (data['description'] as string | null) ?? undefined,
            active: data['active'] !== false,
            order: Number(data['order'] ?? 0),
            showOnPaymentForm: data['showOnPaymentForm'] === true,
            system: data['system'] === true,
        };
    }
}
