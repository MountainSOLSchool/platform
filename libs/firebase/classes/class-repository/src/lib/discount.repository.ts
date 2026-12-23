import { Discount, DiscountDbo, DiscountFactory } from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';

export class DiscountRepository {
    static async get(code: string): Promise<Discount<unknown> | undefined> {
        const document = await DatabaseUtility.fetchFirstMatchingDocument(
            DatabaseUtility.getDatabase().collection('discounts'),
            ['code', '==', code]
        );
        const data = document?.data();
        return data ? DiscountFactory.fromDbo(data as DiscountDbo) : undefined;
    }

    /** The one advertised to families, which applies without typing a code. */
    static async getActiveMultiClass(): Promise<
        | {
              classTypes: Array<string>;
              minimum: number;
              percent: number;
              code: string;
          }
        | undefined
    > {
        const { docs } = await DatabaseUtility.getDatabase()
            .collection('discounts')
            .where('type', '==', 'buy-x-class-type-percent')
            .where('active', '==', true)
            .limit(1)
            .get();
        const data = docs[0]?.data();
        return (
            data && {
                classTypes: data['classTypes'] ?? [],
                minimum: data['minimum'] ?? 0,
                percent: data['percent'] ?? 0,
                code: data['code'] ?? '',
            }
        );
    }
}
