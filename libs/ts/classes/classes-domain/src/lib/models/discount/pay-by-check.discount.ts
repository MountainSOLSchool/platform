import { BasketDiscount } from './basket-discount.abstract';

/** Takes nothing off. It lets a family pay by check instead of by card. */
export class PayByCheckDiscount extends BasketDiscount {
    override type = 'pay-by-check';

    apply(total: number): { updated: number; amount: number } {
        return { updated: total, amount: 0 };
    }
}
