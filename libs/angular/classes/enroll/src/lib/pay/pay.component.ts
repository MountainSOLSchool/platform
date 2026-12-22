import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { UsageCountService } from '@sol/angular/usage-counts';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { PaymentCollectorComponent } from '@sol/payments/braintree-client';
import type {
    CheckoutRefusal,
    CheckoutRequest,
    CheckoutResponse,
    PriceCheckoutRequest,
    PriceCheckoutResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';
import { money } from '../describe-class';
import { DetailsLoadingComponent } from '../details/details-loading.component';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';
import {
    describePrice,
    findUnassigned,
    signedMoney,
    toCheckoutChildren,
} from './order';
import { Explanation, explainRefusal, mayHavePaid } from './refusals';

/** One page to check everything, and one payment for every child. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-pay-step',
    imports: [
        DetailsLoadingComponent,
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        PaymentCollectorComponent,
        RouterLink,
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

    protected readonly money = money;
    protected readonly signedMoney = signedMoney;

    private readonly children = computed(() =>
        toCheckoutChildren(
            this.enroll.picks(),
            this.store.going(),
            this.store.taking()
        )
    );
    /** What has to happen on an earlier step first. */
    protected readonly before = computed<Explanation | undefined>(() => {
        if (this.enroll.pickCount() === 0) {
            return {
                title: 'Pick a class first',
                text: "There's nothing to pay for yet.",
                link: { path: '/enroll/classes', label: 'Pick classes' },
            };
        }
        const [unassigned] = findUnassigned(
            this.enroll.pickedClasses(),
            this.store.going(),
            this.store.taking()
        );
        if (this.store.going().length === 0 || unassigned) {
            return {
                title: "Choose who's going",
                text: unassigned ? `${unassigned}.` : 'Nobody is chosen yet.',
                link: { path: '/enroll/who', label: "Choose who's going" },
            };
        }
        if (this.store.nextEntry()) {
            return {
                title: 'Finish your details first',
                text: 'We need them before anyone can come to class.',
                link: { path: '/enroll/details', label: 'Go to your details' },
            };
        }
        return this.store.signature()
            ? undefined
            : {
                  title: 'Sign the permissions first',
                  text: 'It takes a minute, and covers everyone going.',
                  link: {
                      path: '/enroll/permissions',
                      label: 'Go to permissions',
                  },
              };
    });

    private readonly order = computed<PriceCheckoutRequest | undefined>(
        () =>
            this.enroll.catalog.hasValue() && !this.before()
                ? {
                      children: this.children(),
                      discountCodes: this.codes(),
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
                              this.enroll.discountProgress()
                          ),
                      },
                  ]
                : [];
        });
    });

    protected readonly isAddingCode = signal(false);
    protected readonly codes = signal<Array<string>>([]);
    protected readonly codeNotes = computed(() => {
        const price = this.price.hasValue() ? this.price.value() : undefined;
        return this.codes().map((code) => {
            const found = (price?.children ?? []).flatMap(({ discounts }) =>
                discounts.filter((discount) => discount.code === code)
            );
            return {
                code,
                note: !price
                    ? 'Checking…'
                    : found.length === 0
                      ? "We can't find this code. Check the spelling."
                      : found.some(({ amount }) => amount > 0)
                        ? 'Applied'
                        : "Doesn't apply to these classes",
            };
        });
    });

    protected readonly paymentMethod =
        signal<CheckoutRequest['paymentMethod']>(undefined);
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
        if (code && !this.codes().includes(code)) {
            this.codes.update((codes) => [...codes, code]);
        }
        box.value = '';
    }

    protected removeCode(code: string): void {
        this.codes.update((codes) => codes.filter((other) => other !== code));
    }

    protected async pay(): Promise<void> {
        const order = this.order();
        const total = this.total();
        if (this.isPaying() || !order || total === undefined) return;
        const paymentMethod = total > 0 ? this.paymentMethod() : undefined;
        if (total > 0 && !paymentMethod) {
            this.explain({
                title: 'Choose how to pay',
                text: 'Fill in a card, or pick another way to pay, above the button.',
            });
            return;
        }
        this.problem.set(undefined);
        this.isPaying.set(true);
        const request: CheckoutRequest = {
            ...order,
            checkoutId: this.checkoutId,
            expectedTotal: total,
            ...(paymentMethod && { paymentMethod }),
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
        } else {
            this.refused(answer.refused);
        }
    }

    private async finish(enrolled: {
        total: number;
        email: string;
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
