import {
    Component,
    inject,
    signal,
    ChangeDetectionStrategy,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { NightHillsComponent } from '@sol/header';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { PaymentCollectorComponent } from '@sol/payments/braintree-client';
import { MatButtonModule } from '@angular/material/button';
import { lastValueFrom } from 'rxjs';
import { RequestedUtility } from '@sol/angular/request';
import * as browserDetection from '@braintree/browser-detection';

interface DonateMessage {
    severity: 'error' | 'success' | 'info' | 'warn';
    summary?: string;
    detail: string;
}

@Component({
    selector: 'sol-donate',
    standalone: true,
    imports: [
        FormsModule,
        MatButtonModule,
        NightHillsComponent,
        PaymentCollectorComponent,
    ],
    templateUrl: './donate.component.html',
    styleUrl: './giving.css',
    changeDetection: ChangeDetectionStrategy.Eager,
})
export class DonateComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    donationAmount = signal<number>(5);
    memo = signal<string>('');
    paymentMethodData = signal<{
        nonce: string;
        deviceData: string;
    } | null>(null);
    processing = signal(false);
    /** Payment details can be used once, so a new try starts them over. */
    protected readonly attempt = signal(0);
    messages = signal<DonateMessage[]>([]);
    donationComplete = signal(false);
    transactionId = signal<string>('');

    canDonate = () => {
        return (
            this.donationAmount() >= 5 &&
            this.paymentMethodData() &&
            !this.processing()
        );
    };

    setPaymentMethod(method?: { nonce: string; deviceData: string }) {
        this.paymentMethodData.set(
            method
                ? {
                      nonce: method.nonce,
                      deviceData: method.deviceData,
                  }
                : null
        );
    }

    async processDonation() {
        if (!this.canDonate()) return;

        this.processing.set(true);
        this.messages.set([]);

        try {
            const result = await lastValueFrom(
                this.functions.call<{
                    success: boolean;
                    transactionId: string;
                    message: string;
                }>('donateVenmo', {
                    amount: this.donationAmount(),
                    memo: this.memo().trim() || undefined,
                    paymentMethodNonce: this.paymentMethodData()!.nonce,
                    deviceData: this.paymentMethodData()!.deviceData,
                })
            );

            if (!RequestedUtility.isLoaded(result)) {
                this.messages.set([
                    {
                        severity: 'error',
                        summary: 'Error',
                        detail: 'Unable to process donation. Please try again later.',
                    },
                ]);
                return;
            }

            if (result.success) {
                this.donationComplete.set(true);
                this.transactionId.set(result.transactionId);
            } else {
                this.messages.set([
                    {
                        severity: 'error',
                        summary: 'Donation Failed',
                        detail:
                            result.message ||
                            'Unable to process donation. Please try again.',
                    },
                ]);
            }
        } catch (error) {
            console.error('Donation error:', error);
            this.messages.set([
                {
                    severity: 'error',
                    summary: 'Error',
                    detail: 'An unexpected error occurred. Please try again.',
                },
            ]);
        } finally {
            this.processing.set(false);
            this.attempt.update((attempt) => attempt + 1);
        }
    }

    reset() {
        this.donationAmount.set(5);
        this.memo.set('');
        this.paymentMethodData.set(null);
        this.processing.set(false);
        this.messages.set([]);
        this.donationComplete.set(false);
        this.transactionId.set('');
    }

    isIosButNotSafari() {
        return browserDetection.isIos() && !browserDetection.isIosSafari();
    }
}
