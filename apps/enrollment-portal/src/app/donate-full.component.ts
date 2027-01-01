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
import {
    PaymentCollectorComponent,
    WalletButtonComponent,
    type WalletPayment,
} from '@sol/payments/braintree-client';
import { UserService } from '@sol/auth/user';
import { NightHillsComponent } from '@sol/header';
import { RequestedUtility } from '@sol/angular/request';
import { filter, firstValueFrom } from 'rxjs';
import * as browserDetection from '@braintree/browser-detection';
import { toSignal } from '@angular/core/rxjs-interop';

import { MatButtonModule } from '@angular/material/button';

@Component({
    selector: 'sol-donate-full',
    standalone: true,
    imports: [
        DecimalPipe,
        FormsModule,
        MatButtonModule,
        NightHillsComponent,
        PaymentCollectorComponent,
        WalletButtonComponent,
    ],
    templateUrl: './donate-full.component.html',
    styleUrl: './giving.css',
    changeDetection: ChangeDetectionStrategy.Eager,
})
export class DonateFullComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly userService = inject(UserService);

    private readonly user = toSignal(this.userService.getUser());
    readonly isLoggedIn = computed(() => {
        const user = this.user();
        return user === undefined ? undefined : !!user;
    });

    readonly suggestedAmounts = [25, 50, 100, 250];
    donationAmount = signal<number>(25);
    donorName = signal<string>('');
    donorEmail = linkedSignal(() => this.user()?.email ?? '');
    street = signal<string>('');
    city = signal<string>('');
    state = signal<string>('');
    zip = signal<string>('');
    referralSource = signal<string>('');
    memo = signal<string>('');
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

    donationResult = signal<
        | { status: 'idle' }
        | { status: 'processing' }
        | { status: 'success'; transactionId: string }
        | { status: 'error'; message: string }
    >({ status: 'idle' });

    readonly errorMessage = computed(() => {
        const result = this.donationResult();
        return result.status === 'error' ? result.message : null;
    });

    readonly donationComplete = computed(
        () => this.donationResult().status === 'success'
    );

    readonly transactionId = computed(() => {
        const result = this.donationResult();
        return result.status === 'success' ? result.transactionId : '';
    });

    readonly hasDetails = computed(
        () =>
            this.donorName().trim().length > 0 &&
            this.isValidEmail(this.donorEmail()) &&
            this.donationAmount() >= 1
    );

    canDonate = computed(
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

    processDonation() {
        const paymentMethod = this.paymentMethodData();
        if (!this.canDonate() || !paymentMethod) return;
        void this.donate(paymentMethod, this.donationAmount());
    }

    /** Says if it worked, so a wallet knows what to show. */
    readonly donate = async (
        paymentMethod: WalletPayment,
        amount: number
    ): Promise<boolean> => {
        this.processing.set(true);
        this.donationResult.set({ status: 'processing' });

        const fullAddress = [
            this.street(),
            this.city(),
            this.state(),
            this.zip(),
        ]
            .filter((s) => s.trim())
            .join(', ');

        const result = await firstValueFrom(
            this.functions
                .call<{
                    success: boolean;
                    transactionId: string;
                    message: string;
                }>('donate', {
                    amount,
                    paymentMethodNonce: paymentMethod.nonce,
                    deviceData: paymentMethod.deviceData,
                    paymentMethodType: paymentMethod.type,
                    donorName: this.donorName(),
                    donorEmail: this.donorEmail(),
                    donorAddress: fullAddress || undefined,
                    referralSource: this.referralSource() || undefined,
                    memo: this.memo().trim() || undefined,
                })
                .pipe(filter((result) => RequestedUtility.isComplete(result)))
        );
        if (RequestedUtility.isError(result)) {
            this.donationResult.set({
                status: 'error',
                message:
                    "We couldn't confirm your donation. Please wait a few minutes, and check your email for a receipt before trying again.",
            });
        } else if (result.success) {
            this.donationResult.set({
                status: 'success',
                transactionId: result.transactionId,
            });
        } else {
            this.donationResult.set({
                status: 'error',
                message:
                    result.message ||
                    'Unable to process donation. Please try again.',
            });
        }
        this.processing.set(false);
        this.attempt.update((attempt) => attempt + 1);
        // The reason is at the top, out of sight from the button.
        if (!this.donationComplete()) window.scrollTo({ top: 0 });
        return this.donationComplete();
    };

    reset() {
        this.donationAmount.set(25);
        this.donorName.set('');
        this.street.set('');
        this.city.set('');
        this.state.set('');
        this.zip.set('');
        this.referralSource.set('');
        this.memo.set('');
        this.paymentMethodData.set(undefined);
        this.processing.set(false);
        this.donationResult.set({ status: 'idle' });

        const user = this.user();
        if (user?.email) {
            this.donorEmail.set(user.email);
        }
    }

    isIosButNotSafari() {
        return browserDetection.isIos() && !browserDetection.isIosSafari();
    }
}
