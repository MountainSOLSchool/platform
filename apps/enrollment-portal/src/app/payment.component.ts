import {
    Component,
    inject,
    signal,
    computed,
    linkedSignal,
    ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import {
    PaymentCollectorComponent,
    WalletButtonComponent,
    type WalletPayment,
} from '@sol/payments/braintree-client';
import { UserService } from '@sol/auth/user';
import { RequestedUtility } from '@sol/angular/request';
import { filter, firstValueFrom } from 'rxjs';
import { toSignal } from '@angular/core/rxjs-interop';
import * as browserDetection from '@braintree/browser-detection';

import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatIconModule } from '@angular/material/icon';

@Component({
    selector: 'sol-payment',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        PaymentCollectorComponent,
        MatCardModule,
        MatButtonModule,
        MatProgressSpinnerModule,
        MatIconModule,
        WalletButtonComponent,
    ],
    template: `
        <div class="form-container">
            <mat-card class="form-card">
                <mat-card-header>
                    <mat-card-title>Make a Payment</mat-card-title>
                </mat-card-header>

                <mat-card-content>
                    @if (errorMessage()) {
                        <div class="error-banner">
                            <mat-icon>error</mat-icon>
                            <span>{{ errorMessage() }}</span>
                        </div>
                    }

                    @if (!paymentComplete()) {
                        <form class="form-content">
                            <div class="form-field">
                                <label
                                    class="field-label required"
                                    for="payment-payer-name"
                                    >Full Name</label
                                >
                                <input
                                    id="payment-payer-name"
                                    type="text"
                                    [(ngModel)]="payerName"
                                    name="payerName"
                                    placeholder="Enter your full name"
                                    class="form-input"
                                />
                            </div>

                            <div class="form-field">
                                <label
                                    class="field-label required"
                                    for="payment-payer-email"
                                    >Email Address</label
                                >
                                <input
                                    id="payment-payer-email"
                                    type="email"
                                    [(ngModel)]="payerEmail"
                                    name="payerEmail"
                                    placeholder="your.email@example.com"
                                    class="form-input"
                                />
                            </div>

                            <div class="form-field">
                                <label
                                    class="field-label required"
                                    for="payment-street"
                                    >Street Address</label
                                >
                                <input
                                    id="payment-street"
                                    type="text"
                                    [(ngModel)]="street"
                                    name="street"
                                    placeholder="123 Main St"
                                    class="form-input"
                                />
                            </div>

                            <div class="address-row">
                                <div class="form-field city-field">
                                    <label
                                        class="field-label required"
                                        for="payment-city"
                                        >City</label
                                    >
                                    <input
                                        id="payment-city"
                                        type="text"
                                        [(ngModel)]="city"
                                        name="city"
                                        placeholder="City"
                                        class="form-input"
                                    />
                                </div>

                                <div class="form-field state-field">
                                    <label
                                        class="field-label required"
                                        for="payment-state"
                                        >State</label
                                    >
                                    <input
                                        id="payment-state"
                                        type="text"
                                        [(ngModel)]="state"
                                        name="state"
                                        placeholder="CA"
                                        maxlength="2"
                                        class="form-input uppercase"
                                    />
                                </div>

                                <div class="form-field zip-field">
                                    <label
                                        class="field-label required"
                                        for="payment-zip"
                                        >ZIP</label
                                    >
                                    <input
                                        id="payment-zip"
                                        type="text"
                                        [(ngModel)]="zip"
                                        name="zip"
                                        placeholder="12345"
                                        maxlength="5"
                                        class="form-input"
                                    />
                                </div>
                            </div>

                            <div class="form-field">
                                <label
                                    class="field-label"
                                    for="payment-invoice-number"
                                    >Invoice Number (optional)</label
                                >
                                <input
                                    id="payment-invoice-number"
                                    type="text"
                                    [(ngModel)]="invoiceNumber"
                                    name="invoiceNumber"
                                    placeholder="e.g., INV-2024-001"
                                    class="form-input"
                                />
                            </div>

                            <div class="form-field">
                                <label
                                    class="field-label required"
                                    for="payment-category"
                                    >What is this payment for?</label
                                >
                                <select
                                    id="payment-category"
                                    [(ngModel)]="categoryId"
                                    name="categoryId"
                                    class="form-input"
                                >
                                    <option value="" disabled>
                                        Choose a category
                                    </option>
                                    @for (
                                        category of categories();
                                        track category.id
                                    ) {
                                        <option [value]="category.id">
                                            {{ category.name }}
                                        </option>
                                    }
                                </select>
                            </div>

                            <div class="form-field">
                                <label
                                    class="field-label required"
                                    for="payment-purpose"
                                    >Details</label
                                >
                                <input
                                    id="payment-purpose"
                                    type="text"
                                    [(ngModel)]="purpose"
                                    name="purpose"
                                    placeholder="e.g., First Aid Class - ABC Company, or Spring Gala raffle"
                                    class="form-input"
                                />
                            </div>

                            <div class="form-field">
                                <label
                                    class="field-label required"
                                    for="payment-amount"
                                    >Payment Amount</label
                                >
                                <div class="amount-input-wrapper">
                                    <span class="currency-prefix">$</span>
                                    <input
                                        id="payment-amount"
                                        type="number"
                                        [(ngModel)]="paymentAmount"
                                        name="paymentAmount"
                                        placeholder="0.00"
                                        min="1"
                                        class="form-input amount-input"
                                        [class.input-error]="
                                            amountExceedsLimit()
                                        "
                                    />
                                </div>
                                @if (amountExceedsLimit()) {
                                    <span class="field-error">
                                        For amounts over $9,999, please contact
                                        us at
                                        <a href="mailto:info@mountainsol.org"
                                            >info&#64;mountainsol.org</a
                                        >
                                    </span>
                                } @else {
                                    <span class="field-hint">Minimum: $1</span>
                                }
                            </div>

                            @if (isIosButNotSafari()) {
                                <div class="ios-warning">
                                    <mat-icon>info</mat-icon>
                                    <span
                                        >Please use Safari on iOS to use Venmo
                                        as an option.</span
                                    >
                                </div>
                            }

                            @if (isLoggedIn() !== undefined) {
                                <div class="form-field">
                                    <span
                                        class="field-label required"
                                        id="payment-method-label"
                                        >Payment Method</span
                                    >
                                    <sol-wallet-button
                                        [total]="paymentAmount() ?? undefined"
                                        [charge]="pay"
                                        [missing]="
                                            hasDetails()
                                                ? undefined
                                                : 'Fill in the required fields above first.'
                                        "
                                        [disabled]="processing()"
                                    />
                                    <sol-payment-collector
                                        role="group"
                                        aria-labelledby="payment-method-label"
                                        [anonymous]="!isLoggedIn()"
                                        [paymentMethods]="['card', 'venmo']"
                                        (paymentMethod)="
                                            setPaymentMethod($event)
                                        "
                                    >
                                    </sol-payment-collector>
                                </div>
                            }

                            <button
                                mat-raised-button
                                color="primary"
                                class="submit-button"
                                [disabled]="!canPay() || processing()"
                                (click)="processPayment()"
                            >
                                @if (processing()) {
                                    <mat-spinner diameter="20"></mat-spinner>
                                } @else {
                                    <mat-icon>check</mat-icon>
                                }
                                <span>{{
                                    processing()
                                        ? 'Processing...'
                                        : 'Submit Payment'
                                }}</span>
                            </button>
                        </form>
                    } @else {
                        <div class="success-content">
                            <div class="success-icon">
                                <mat-icon>check_circle</mat-icon>
                            </div>
                            <h2>Payment Successful!</h2>
                            <p>
                                Your payment of
                                <strong
                                    >\${{
                                        paymentAmount() | number: '1.2-2'
                                    }}</strong
                                >
                                has been processed successfully.
                            </p>
                            <p>
                                A confirmation email has been sent to
                                <strong>{{ payerEmail() }}</strong
                                >.
                            </p>
                            <p class="transaction-id">
                                <strong>Transaction ID:</strong>
                                {{ transactionId() }}
                            </p>
                            <button
                                mat-raised-button
                                color="primary"
                                (click)="reset()"
                            >
                                Make Another Payment
                            </button>
                        </div>
                    }
                </mat-card-content>
            </mat-card>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: [
        `
            :host {
                display: block;
                min-height: 100vh;
            }

            .form-container {
                padding: 1rem;
                display: flex;
                justify-content: center;
                align-items: flex-start;
                min-height: 100vh;
            }

            .form-card {
                width: 100%;
                max-width: 600px;
            }

            mat-card-header {
                margin-bottom: 1.5rem;
            }

            mat-card-title {
                font-size: 1.5rem;
                font-weight: 500;
            }

            mat-card-subtitle a {
                color: var(--sol-primary);
                text-decoration: none;
            }

            mat-card-subtitle a:hover {
                text-decoration: underline;
            }

            .form-content {
                display: flex;
                flex-direction: column;
                gap: 1.25rem;
            }

            .form-field {
                display: flex;
                flex-direction: column;
                gap: 0.5rem;
            }

            .field-label {
                font-weight: 500;
                font-size: 0.875rem;
                color: var(--sol-label-color);
            }

            .field-label.required::after {
                content: ' *';
                color: var(--sol-error);
            }

            .form-input {
                width: 100%;
                padding: 0.75rem;
                font-size: 1rem;
                border: 1px solid var(--sol-input-border);
                border-radius: 4px;
                background: white;
                box-sizing: border-box;
                transition:
                    border-color 0.2s,
                    box-shadow 0.2s;
            }

            .form-input:focus {
                outline: none;
                border-color: var(--sol-input-focus);
                box-shadow: 0 0 0 1px var(--sol-input-focus);
            }

            .form-input::placeholder {
                color: var(--sol-input-placeholder);
            }

            .form-input.uppercase {
                text-transform: uppercase;
            }

            .address-row {
                display: grid;
                grid-template-columns: 1fr 100px 120px;
                gap: 1rem;
            }

            .city-field,
            .state-field,
            .zip-field {
                min-width: 0;
            }

            .amount-input-wrapper {
                position: relative;
                display: flex;
                align-items: center;
            }

            .currency-prefix {
                position: absolute;
                left: 0.75rem;
                color: var(--sol-hint-color);
                font-size: 1rem;
                pointer-events: none;
            }

            .amount-input {
                padding-left: 1.75rem !important;
            }

            .field-hint {
                font-size: 0.75rem;
                color: var(--sol-hint-color);
            }

            .field-error {
                font-size: 0.75rem;
                color: var(--sol-error);
            }

            .field-error a {
                color: var(--sol-error);
            }

            .input-error {
                border-color: var(--sol-error) !important;
            }

            .error-banner {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                padding: 1rem;
                background-color: var(--sol-error-light);
                color: var(--sol-error);
                border-radius: 4px;
                margin-bottom: 1rem;
            }

            .error-banner mat-icon {
                flex-shrink: 0;
            }

            .ios-warning {
                display: flex;
                align-items: center;
                gap: 0.5rem;
                padding: 0.75rem;
                background-color: var(--sol-warning-light);
                color: var(--sol-warning);
                border-radius: 4px;
            }

            .submit-button {
                height: 48px;
                font-size: 1rem;
                margin-top: 0.5rem;
                background-color: var(--sol-primary) !important;
                color: var(--sol-primary-on) !important;
                display: inline-flex !important;
                align-items: center;
                justify-content: center;
            }

            .submit-button:disabled {
                background-color: var(--sol-disabled-bg-alpha) !important;
                color: var(--sol-disabled-text-alpha) !important;
            }

            .submit-button ::ng-deep .mdc-button__label {
                display: flex;
                align-items: center;
            }

            .submit-button mat-spinner,
            .submit-button mat-icon {
                margin-right: 8px;
            }

            .success-content {
                text-align: center;
                padding: 2rem 0;
            }

            .success-icon {
                margin-bottom: 1rem;
            }

            .success-icon mat-icon {
                font-size: 64px;
                width: 64px;
                height: 64px;
                color: var(--sol-success);
            }

            .success-content h2 {
                margin: 0 0 1rem 0;
                color: var(--sol-on-surface-secondary);
            }

            .success-content p {
                margin: 0.5rem 0;
                color: var(--sol-on-surface-variant);
            }

            .transaction-id {
                margin-top: 1rem !important;
                padding: 0.5rem;
                background-color: var(--sol-surface-variant);
                border-radius: 4px;
                font-family: monospace;
            }

            .success-content button {
                margin-top: 1.5rem;
                background-color: var(--sol-primary) !important;
                color: var(--sol-primary-on) !important;
            }

            @media (max-width: 768px) {
                .form-container {
                    padding: 0.5rem;
                }

                .address-row {
                    grid-template-columns: 1fr;
                }

                .submit-button {
                    height: 56px;
                }
            }
        `,
    ],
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
