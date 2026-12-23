import { DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { money } from '@sol/classes/domain';
import type { FamilyPayment } from '@sol/ts/firebase/api-types';

/** One charge and everyone it was for. Closed until someone looks. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-family-payment',
    imports: [DatePipe, MatIcon],
    template: `
        <details class="card">
            <summary>
                <span>
                    <b>{{ payment().paidAtMs | date: 'longDate' }}</b>
                    <span class="muted">{{ names() }}</span>
                </span>
                <span class="amount">
                    <b>{{ total() }}</b>
                    @if (status(); as status) {
                        <span class="muted">{{ status }}</span>
                    }
                </span>
                <mat-icon aria-hidden="true">expand_more</mat-icon>
            </summary>
            @for (child of payment().children; track $index) {
                <p class="line">
                    <span>
                        {{ child.name }}
                        @if (child.isCancelled) {
                            (cancelled)
                        }
                        <span class="muted">{{
                            child.classTitles.join(', ')
                        }}</span>
                    </span>
                    <span>{{ money(child.paid) }}</span>
                </p>
            }
            @if (payment().saved > 0) {
                <p class="muted">
                    Discounts saved you {{ money(payment().saved) }}.
                </p>
            }
            @if (payment().refunded > 0) {
                <p class="line">
                    <span>Refunded</span>
                    <span>−{{ money(payment().refunded) }}</span>
                </p>
            }
            <p class="muted">
                @if (payment().transactionId) {
                    Transaction ID: {{ payment().transactionId }}
                } @else if (payment().total > 0) {
                    Paid by check
                } @else {
                    Nothing to pay
                }
            </p>
        </details>
    `,
    styleUrl: '../../account.css',
    styles: `
        details.card {
            display: block;
        }
        details[open] mat-icon {
            transform: rotate(180deg);
        }
        details[open] > * + * {
            margin-top: 12px;
        }
        summary,
        .line {
            display: flex;
            justify-content: space-between;
            gap: 16px;
        }
        summary {
            min-height: 44px;
            cursor: pointer;
        }
        summary .muted,
        .line .muted {
            display: block;
        }
        summary::-webkit-details-marker {
            display: none;
        }
        .amount {
            margin-left: auto;
            text-align: right;
        }
    `,
})
export class FamilyPaymentComponent {
    readonly payment = input.required<FamilyPayment>();

    protected readonly money = money;
    protected readonly names = computed(() =>
        new Intl.ListFormat('en-US').format(
            this.payment().children.map(({ name }) => name)
        )
    );
    protected readonly total = computed(() => {
        const { total } = this.payment();
        return total > 0 ? money(total) : 'Free';
    });
    protected readonly status = computed(() => {
        const { refunded, total, children } = this.payment();
        if (refunded > 0)
            return refunded >= total ? 'Refunded' : 'Partly refunded';
        return children.every(({ isCancelled }) => isCancelled)
            ? 'Cancelled'
            : undefined;
    });
}
