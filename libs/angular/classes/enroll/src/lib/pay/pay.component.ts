import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { UsageCountService } from '@sol/angular/usage-counts';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    PaymentCollectorComponent,
    WalletButtonComponent,
    type WalletPayment,
} from '@sol/payments/braintree-client';
import type {
    CheckDue,
    CheckoutRefusal,
    CheckoutRequest,
    CheckoutResponse,
    PriceCheckoutRequest,
    PriceCheckoutResponse,
} from '@sol/ts/firebase/api-types';
import { filter, firstValueFrom, of, timeout } from 'rxjs';
import { money } from '../describe-class';
import { DetailsLoadingComponent } from '../details/details-loading.component';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';
import { EnrollSteps } from '../enroll-steps';
import { CheckDueComponent } from './check-due.component';
import { describePrice, signedMoney } from './order';
import { Explanation, explainRefusal, mayHavePaid } from './refusals';

const LONGEST_CARD_WAIT_MS = 15_000;
/** Braintree takes this long to notice a tap on a saved card. */
const SAVED_CARD_TAP_MS = 500;

/** One page to check everything, and one payment for every child. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-pay-step',
    imports: [
        CheckDueComponent,
        DetailsLoadingComponent,
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        PaymentCollectorComponent,
        RouterLink,
        WalletButtonComponent,
    ],
    templateUrl: './pay.component.html',
    styleUrls: ['../details/details.css', './pay.component.css'],
})
export class PayComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly usageCounts = inject(UsageCountService);
    private readonly router = inject(Router);
    protected readonly store = inject(FamilyStore);
    protected readonly enroll = inject(EnrollStore);
    private readonly steps = inject(EnrollSteps);

    protected readonly money = money;
    protected readonly signedMoney = signedMoney;

    private readonly children = this.steps.order;
    protected readonly before = this.steps.before;

    private readonly order = computed<PriceCheckoutRequest | undefined>(
        () =>
            this.enroll.catalog.hasValue() && !this.before()
                ? {
                      children: this.children(),
                      discountCodes: this.enroll.codes(),
                  }
                : undefined,
        // Compared by content, so the same order isn't priced again.
        { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
    );
    protected readonly price = rxResource({
        params: () => this.order(),
        stream: ({ params }) =>
            requestOrThrow<PriceCheckoutResponse>(
                this.functions,
                'priceCheckout',
                params
            ),
    });
    protected readonly total = computed(() =>
        this.price.hasValue() ? this.price.value().total : undefined
    );
    /** Set when one of their codes lets them pay by check. */
    protected readonly check = computed(() =>
        this.price.hasValue() ? this.price.value().check : undefined
    );
    protected readonly receipts = computed(() => {
        const price = this.price.hasValue() ? this.price.value() : undefined;
        const groups = this.enroll.semesters().flatMap(({ groups }) => groups);
        return this.store.going().flatMap((child, index) => {
            const order = this.children()[index];
            const childPrice = price?.children[index];
            return childPrice
                ? [
                      {
                          child,
                          total: childPrice.total,
                          lines: describePrice(
                              order,
                              childPrice,
                              this.enroll.pickedClasses(),
                              groups,
                              this.enroll.multiClassDiscount()
                          ),
                      },
                  ]
                : [];
        });
    });

    protected readonly isAddingCode = signal(this.enroll.codes().length > 0);
    protected readonly codeNotes = computed(() => {
        const price = this.price.hasValue() ? this.price.value() : undefined;
        return this.enroll.codes().map((code) => {
            const found = (price?.children ?? []).flatMap(({ discounts }) =>
                discounts.filter((discount) => discount.code === code)
            );
            return {
                code,
                note: !price
                    ? 'Checking…'
                    : found.length === 0
                      ? "We can't find this code. Check the spelling."
                      : price.check?.code === code
                        ? 'You can pay by check'
                        : found.some(({ amount }) => amount > 0)
                          ? 'Applied'
                          : "Doesn't apply to these classes",
            };
        });
    });

    protected readonly paymentMethod =
        signal<CheckoutRequest['paymentMethod']>(undefined);
    private readonly paymentMethodChanges = toObservable(this.paymentMethod);
    private readonly collector = viewChild(PaymentCollectorComponent);
    /** Payment details can be used once, so a new try starts them over. */
    protected readonly attempt = signal(0);
    protected readonly isPaying = signal(false);
    protected readonly problem = signal<Explanation | undefined>(undefined);
    private checkoutId = crypto.randomUUID();

    private readonly problemBox =
        viewChild<ElementRef<HTMLElement>>('problemBox');

    constructor() {
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    protected addCode(event: Event, box: HTMLInputElement): void {
        event.preventDefault();
        const code = box.value.trim().toUpperCase();
        if (code) this.enroll.addCode(code);
        box.value = '';
    }

    protected async pay(): Promise<void> {
        if (this.isPaying()) return;
        if (!this.paymentMethod()) await this.waitForCard();
        const order = this.order();
        const total = this.total();
        if (!order || total === undefined) return;
        const isByCheck = !!this.check();
        const needsCard = total > 0 && !isByCheck;
        const paymentMethod = needsCard ? this.paymentMethod() : undefined;
        if (needsCard && !paymentMethod) {
            this.explain({
                title: 'Choose how to pay',
                text: 'Under "Pay with", tap your card if it\'s shown, or fill in a new one.',
            });
            return;
        }
        await this.charge(order, total, {
            ...(isByCheck && { isByCheck }),
            ...(paymentMethod && { paymentMethod }),
        });
    }

    /** The total is the one the wallet showed, even if ours has changed. */
    protected readonly payWithWallet = async (
        { nonce, deviceData }: WalletPayment,
        total: number
    ): Promise<boolean> => {
        const order = this.order();
        return (
            !!order &&
            !this.check() &&
            !this.isPaying() &&
            (await this.charge(order, total, {
                paymentMethod: { nonce, deviceData },
            }))
        );
    };

    private async charge(
        order: PriceCheckoutRequest,
        total: number,
        payment: Pick<CheckoutRequest, 'paymentMethod' | 'isByCheck'>
    ): Promise<boolean> {
        this.problem.set(undefined);
        this.isPaying.set(true);
        const request: CheckoutRequest = {
            ...order,
            checkoutId: this.checkoutId,
            expectedTotal: total,
            ...payment,
        };
        // A lost answer is no proof that nothing was charged.
        const answer = await firstValueFrom(
            requestOrThrow<CheckoutResponse>(
                this.functions,
                'checkout',
                request
            )
        ).catch((): CheckoutResponse => ({ refused: { reason: 'unsure' } }));
        this.isPaying.set(false);
        if ('enrolled' in answer) {
            await this.finish(answer.enrolled);
            return true;
        }
        this.refused(answer.refused);
        return false;
    }

    /** Tapping Pay right after the last digit is quicker than Braintree. */
    private async waitForCard(): Promise<void> {
        const collector = this.collector();
        if (!collector) return;
        this.problem.set(undefined);
        this.isPaying.set(true);
        try {
            await firstValueFrom(
                this.paymentMethodChanges.pipe(
                    filter(Boolean),
                    timeout({
                        first: collector.hasDetails()
                            ? LONGEST_CARD_WAIT_MS
                            : SAVED_CARD_TAP_MS,
                        with: () => of(null),
                    })
                ),
                // Leaving the page ends it without a value.
                { defaultValue: null }
            );
        } finally {
            this.isPaying.set(false);
        }
    }

    private async finish(enrolled: {
        total: number;
        email: string;
        check?: CheckDue;
    }): Promise<void> {
        const classes = this.enroll.pickedClasses();
        const children = this.children();
        this.enroll.finish({
            ...enrolled,
            children: this.store.going().map(({ firstName }, index) => ({
                firstName,
                classes: classes.filter(({ id }) =>
                    children[index].classes.some((c) => c.id === id)
                ),
            })),
        });
        await this.router.navigate(['/enroll/done'], { replaceUrl: true });
        this.store.loaded.reload();
    }

    private refused(refusal: CheckoutRefusal): void {
        this.usageCounts.countEvent(`enroll-pay-${refusal.reason}`);
        const classes = this.enroll.pickedClasses();
        const children = this.store.going();
        // Before reloading, which can take a full class off the list.
        this.explain(
            explainRefusal(refusal, {
                ofClass: (id) =>
                    classes.find((c) => c.id === id)?.title ?? 'A class',
                ofChild: (id) =>
                    children.find((c) => c.id === id)?.firstName ??
                    'Your child',
            })
        );
        if (!mayHavePaid(refusal)) this.checkoutId = crypto.randomUUID();
        this.paymentMethod.set(undefined);
        this.attempt.update((attempt) => attempt + 1);
        if (refusal.reason === 'priceChanged') this.price.reload();
        if (
            refusal.reason === 'priceChanged' ||
            refusal.reason === 'classesUnavailable'
        ) {
            this.enroll.catalog.reload();
        }
        if (
            refusal.reason === 'notSigned' ||
            refusal.reason === 'detailsMissing'
        ) {
            this.store.loaded.reload();
        }
    }

    private explain(problem: Explanation): void {
        this.problem.set(problem);
        setTimeout(() => this.problemBox()?.nativeElement.focus());
    }
}
