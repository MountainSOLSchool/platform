import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { describeDays, money } from '../describe-class';
import { EnrollStore } from '../enroll.store';

/** What's picked and what it costs. The server works out every amount. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-order-summary',
    template: `
        <h2>Your enrollment</h2>
        @if (store.pickCount() === 0) {
            <p>Classes you add show up here with the total.</p>
        } @else {
            <ul>
                @for (class of store.pickedClasses(); track class.id) {
                    <li>
                        <b>{{ class.title }}</b>
                        <span>{{ describeDays(class.weekday) }}</span>
                    </li>
                }
            </ul>
            @if (store.costs(); as costs) {
                @for (discount of costs.discountAmounts; track discount.code) {
                    @if (discount.amount > 0) {
                        <p class="line discount">
                            <span>Discount</span>
                            <span>-{{ money(discount.amount) }}</span>
                        </p>
                    }
                }
                <p class="line total">
                    <span>Total</span>
                    <strong>{{ money(costs.finalTotal) }}</strong>
                </p>
            }
        }
    `,
    styles: `
        h2 {
            margin: 0 0 12px;
            font-size: 26px !important;
        }
        p {
            margin: 0;
        }
        ul {
            margin: 0 0 12px;
            padding: 0 0 12px;
            border-bottom: 1px solid var(--enroll-line);
            list-style: none;
        }
        li + li {
            margin-top: 10px;
        }
        li span {
            display: block;
            color: var(--enroll-muted);
        }
        .line {
            display: flex;
            align-items: baseline;
            justify-content: space-between;
        }
        .discount {
            color: var(--sol-primary);
            font-weight: 700;
        }
        .total span {
            font-size: 18px;
            font-weight: 700;
        }
        strong {
            font: 600 30px var(--sol-font-heading);
        }
    `,
})
export class OrderSummaryComponent {
    protected readonly store = inject(EnrollStore);
    protected readonly money = money;
    protected readonly describeDays = describeDays;
}
