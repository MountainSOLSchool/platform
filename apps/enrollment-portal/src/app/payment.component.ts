import {
    Component,
    inject,
    signal,
    computed,
    linkedSignal,
    ChangeDetectionStrategy,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    PaymentCollectorComponent,
    WalletButtonComponent,
    type WalletPayment,
} from '@sol/payments/braintree-client';
import { UserService } from '@sol/auth/user';
import { NightHillsComponent } from '@sol/header';
import { RequestedUtility } from '@sol/angular/request';
import { filter, firstValueFrom } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import * as browserDetection from '@braintree/browser-detection';

import { MatButtonModule } from '@angular/material/button';

@Component({
    selector: 'sol-payment',
    standalone: true,
    imports: [
        DecimalPipe,
        FormsModule,
        MatButtonModule,
        NightHillsComponent,
        PaymentCollectorComponent,
        WalletButtonComponent,
    ],
    templateUrl: './payment.component.html',
    styleUrl: './giving.css',
    changeDetection: ChangeDetectionStrategy.Eager,
})
export class PaymentComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly userService = inject(UserService);
    private readonly api = inject(MountainSolApiService);

    private readonly categoriesResponse = toSignal(
        this.api.getPaymentCategories(undefined as never)
    );
    readonly categories = computed(
        () =>
            this.categoriesResponse()?.categories.filter(
                (c) => c.active && c.showOnPaymentForm
            ) ?? []
    );

    private readonly user = toSignal(this.userService.getUser());
    readonly isLoggedIn = computed(() => {
        const user = this.user();
        return user === undefined ? undefined : !!user;
    });

    paymentAmount = signal<number | null>(null);
    payerName = signal<string>('');
    payerEmail = linkedSignal(() => this.user()?.email ?? '');
    street = signal<string>('');
    city = signal<string>('');
    state = signal<string>('');
    zip = signal<string>('');
    invoiceNumber = signal<string>('');
    purpose = signal<string>('');
    categoryId = signal<string>('');
    paymentMethodData = signal<
        | {
              nonce: string;
              deviceData: string;
              type: string;
          }
        | undefined
    >(undefined);
    processing = signal(false);
    /** Payment details can be used once, so a new try starts them over. */
    protected readonly attempt = signal(0);

    paymentResult = signal<
        | { status: 'idle' }
        | { status: 'processing' }
        | { status: 'success'; transactionId: string }
        | { status: 'error'; message: string }
    >({ status: 'idle' });

    readonly errorMessage = computed(() => {
        const result = this.paymentResult();
        return result.status === 'error' ? result.message : null;
    });

    readonly amountExceedsLimit = computed(() => {
        const amount = this.paymentAmount();
        return amount !== null && amount > 9999;
    });

    readonly paymentComplete = computed(
        () => this.paymentResult().status === 'success'
    );

    readonly transactionId = computed(() => {
        const result = this.paymentResult();
        return result.status === 'success' ? result.transactionId : '';
    });

    readonly hasDetails = computed(() => {
        const hasName = this.payerName().trim().length > 0;
        const hasValidEmail = this.isValidEmail(this.payerEmail());
        const hasAddress =
            this.street().trim().length > 0 &&
            this.city().trim().length > 0 &&
            this.state().trim().length === 2 &&
            this.zip().trim().length === 5;
        const hasCategory = this.categoryId() !== '';
        const hasPurpose = this.purpose().trim().length > 0;
        const amount = this.paymentAmount();
        const hasValidAmount = amount !== null && amount >= 1 && amount <= 9999;

        return (
            hasName &&
            hasValidEmail &&
            hasAddress &&
            hasCategory &&
            hasPurpose &&
            hasValidAmount
        );
    });

    readonly canPay = computed(
        () =>
            this.hasDetails() &&
            !!this.paymentMethodData() &&
            !this.processing()
    );

    isValidEmail(email: string): boolean {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        return emailRegex.test(email);
    }

    setPaymentMethod(
        method:
            | {
                  nonce: string;
                  deviceData: string;
                  type: string;
              }
            | undefined
    ) {
        this.paymentMethodData.set(method);
    }

    processPayment() {
        const paymentMethod = this.paymentMethodData();
        const amount = this.paymentAmount();
        if (!this.canPay() || !paymentMethod || amount === null) return;
        void this.pay(paymentMethod, amount);
    }

    /** Says if it worked, so a wallet knows what to show. */
    readonly pay = async (
        paymentMethod: WalletPayment,
        amount: number
    ): Promise<boolean> => {
        this.processing.set(true);
        this.paymentResult.set({ status: 'processing' });

        const fullAddress = [
            this.street(),
            this.city(),
            this.state(),
            this.zip(),
        ].join(', ');

        const result = await firstValueFrom(
            this.functions
                .call<{
                    success: boolean;
                    transactionId: string;
                    message: string;
                }>('payment', {
                    amount,
                    paymentMethodNonce: paymentMethod.nonce,
                    deviceData: paymentMethod.deviceData,
                    paymentMethodType: paymentMethod.type,
                    payerName: this.payerName(),
                    payerEmail: this.payerEmail(),
                    payerAddress: fullAddress,
                    invoiceNumber: this.invoiceNumber() || undefined,
                    purpose: this.purpose(),
                    categoryId: this.categoryId(),
                })
                .pipe(filter((result) => RequestedUtility.isComplete(result)))
        );
        if (RequestedUtility.isError(result)) {
            this.paymentResult.set({
                status: 'error',
                message:
                    "We couldn't confirm your payment. Please wait a few minutes, and check your email for a receipt before trying again.",
            });
        } else if (result.success) {
            this.paymentResult.set({
                status: 'success',
                transactionId: result.transactionId,
            });
        } else {
            this.paymentResult.set({
                status: 'error',
                message:
                    result.message ||
                    'Unable to process payment. Please try again.',
            });
        }
        this.processing.set(false);
        this.attempt.update((attempt) => attempt + 1);
        // The reason is at the top, out of sight from the button.
        if (!this.paymentComplete()) window.scrollTo({ top: 0 });
        return this.paymentComplete();
    };

    reset() {
        this.paymentAmount.set(null);
        this.payerName.set('');
        this.street.set('');
        this.city.set('');
        this.state.set('');
        this.zip.set('');
        this.invoiceNumber.set('');
        this.purpose.set('');
        this.categoryId.set('');
        this.paymentMethodData.set(undefined);
        this.processing.set(false);
        this.paymentResult.set({ status: 'idle' });

        const user = this.user();
        if (user?.email) {
            this.payerEmail.set(user.email);
        }
    }

    isIosButNotSafari() {
        return browserDetection.isIos() && !browserDetection.isIosSafari();
    }
}
