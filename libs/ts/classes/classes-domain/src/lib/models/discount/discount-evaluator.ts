import { AmountDiscount } from './amount';
import { ClassesPercentDiscount } from './classes-percent';
import { DiscountDbo } from './discount.dbo';
import { FreeClassesDiscount } from './free-classes-discount';
import { PayByCheckDiscount } from './pay-by-check.discount';
import { PercentDiscount } from './percent';
import { BuyXClassTypePercentDiscount } from './buy-x-class-type-percent.discount';
import { AmountBeforeDateDiscount } from './amount-before-date';

export class DiscountFactory {
    static fromDbo(dbo: DiscountDbo) {
        switch (dbo.type) {
            case 'amount':
                return new AmountDiscount(dbo as AmountDiscount);
            case 'amount-before-date':
                return new AmountBeforeDateDiscount(
                    dbo as AmountBeforeDateDiscount
                );
            case 'buy-x-class-type-percent':
                return new BuyXClassTypePercentDiscount(
                    dbo as BuyXClassTypePercentDiscount
                );
            case 'classes-percent':
                return new ClassesPercentDiscount(
                    dbo as ClassesPercentDiscount
                );
            case 'free-classes':
                return new FreeClassesDiscount(dbo as FreeClassesDiscount);
            case 'pay-by-check':
                return new PayByCheckDiscount(dbo as PayByCheckDiscount);
            case 'percent':
                return new PercentDiscount(dbo as PercentDiscount);
        }
        throw new Error(`Unknown discount type: ${dbo.type}`);
    }
}
