import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    inject,
    signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ReactiveFormsModule, FormControl, Validators } from '@angular/forms';
import { filter, firstValueFrom, map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
    PaymentCollectorComponent,
    WalletButtonComponent,
    type WalletPayment,
} from '@sol/payments/braintree-client';
import { RequestedUtility, requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { NightHillsComponent } from '@sol/header';
import type { GetMedicClassesResponse } from '@sol/ts/firebase/api-types';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import { CurrencyPipe } from '@angular/common';

interface MedicClassOption {
    id: string;
    name: string;
    description: string;
    cost: number;
    location: string;
    date: string;
    time: string;
    enrolledCount: number;
    maxStudents: number;
}

type SignUpState =
    | { status: 'loading' }
    | { status: 'selecting'; classes: MedicClassOption[] }
    | { status: 'form'; selectedClass: MedicClassOption }
    | { status: 'submitting'; selectedClass: MedicClassOption }
    | { status: 'confirmed'; transactionId: string; className: string }
    | { status: 'error'; message: string; selectedClass?: MedicClassOption };

@Component({
    selector: 'sol-medic-sign-up',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        CurrencyPipe,
        MatButtonModule,
        MatProgressSpinnerModule,
        NightHillsComponent,
        PaymentCollectorComponent,
        ReactiveFormsModule,
        WalletButtonComponent,
    ],
    templateUrl: './medic-sign-up.component.html',
    styleUrl: './medic-sign-up.component.css',
})
export class MedicSignUpComponent {
    readonly #api = inject(MountainSolApiService);
    readonly #functions = inject(FirebaseFunctionsService);

    readonly state = signal<SignUpState>({ status: 'loading' });

    readonly title = computed(() => {
        switch (this.state().status) {
            case 'form':
            case 'submitting':
                return 'Sign up';
            case 'confirmed':
                return "You're in!";
            default:
                return 'Medic classes';
        }
    });

    readonly selectingClasses = computed(() => {
        const s = this.state();
        return s.status === 'selecting' ? s.classes : [];
    });

    readonly formClass = computed(() => {
        const s = this.state();
        return s.status === 'form' || s.status === 'submitting'
            ? s.selectedClass
            : undefined;
    });

    readonly confirmedClassName = computed(() => {
        const s = this.state();
        return s.status === 'confirmed' ? s.className : '';
    });

    readonly confirmedTransactionId = computed(() => {
        const s = this.state();
        return s.status === 'confirmed' ? s.transactionId : '';
    });

    readonly errorMessage = computed(() => {
        const s = this.state();
        return s.status === 'error' ? s.message : '';
    });

    readonly nameControl = new FormControl('', {
        nonNullable: true,
        validators: [Validators.required],
    });
    readonly emailControl = new FormControl('', {
        nonNullable: true,
        validators: [Validators.required, Validators.email],
    });

    readonly #paymentMethod = signal<{
        nonce: string;
        deviceData: string;
        type: string;
    } | null>(null);

    readonly #nameValid = toSignal(
        this.nameControl.statusChanges.pipe(map(() => this.nameControl.valid)),
        { initialValue: this.nameControl.valid }
    );
    readonly #emailValid = toSignal(
        this.emailControl.statusChanges.pipe(
            map(() => this.emailControl.valid)
        ),
        { initialValue: this.emailControl.valid }
    );

    readonly hasDetails = computed(
        () => this.#nameValid() && this.#emailValid()
    );

    readonly canSubmit = computed(
        () =>
            this.state().status === 'form' &&
            this.hasDetails() &&
            this.#paymentMethod() !== null
    );

    constructor() {
        this.loadClasses();
        // Each step replaces the last, so start it from the top.
        effect(() => {
            this.title();
            window.scrollTo({ top: 0 });
        });
    }

    loadClasses(): void {
        this.state.set({ status: 'loading' });
        requestOrThrow<GetMedicClassesResponse>(
            this.#functions,
            'getMedicClasses'
        ).subscribe({
            next: (res) => {
                this.state.set({ status: 'selecting', classes: res.classes });
            },
            error: () => {
                this.state.set({
                    status: 'error',
                    message: 'Unable to load classes. Please try again.',
                });
            },
        });
    }

    selectClass(cls: MedicClassOption): void {
        this.state.set({ status: 'form', selectedClass: cls });
    }

    backToSelection(): void {
        this.loadClasses();
    }

    setPaymentMethod(
        event: { nonce: string; deviceData: string; type: string } | undefined
    ): void {
        this.#paymentMethod.set(
            event
                ? {
                      nonce: event.nonce,
                      deviceData: event.deviceData,
                      type: event.type,
                  }
                : null
        );
    }

    submit(): void {
        const pm = this.#paymentMethod();
        const cost = this.formClass()?.cost;
        if (pm && cost !== undefined) void this.register(pm, cost);
    }

    /** Says if it worked, so a wallet knows what to show. */
    readonly register = async (
        pm: WalletPayment,
        expectedCost: number
    ): Promise<boolean> => {
        const s = this.state();
        if (s.status !== 'form') return false;

        this.state.set({
            status: 'submitting',
            selectedClass: s.selectedClass,
        });

        try {
            const res = await firstValueFrom(
                this.#api
                    .enrollMedic({
                        classId: s.selectedClass.id,
                        studentName: this.nameControl.value,
                        studentEmail: this.emailControl.value,
                        paymentMethodNonce: pm.nonce,
                        deviceData: pm.deviceData,
                        paymentMethodType: pm.type,
                        expectedCost,
                    })
                    .pipe(filter((res) => RequestedUtility.isComplete(res)))
            );
            if (RequestedUtility.isError(res)) {
                this.state.set({
                    status: 'error',
                    message:
                        "We couldn't confirm your registration. Please wait a few minutes, and check your email for a receipt before trying again.",
                    selectedClass: s.selectedClass,
                });
            } else if (res.success) {
                this.state.set({
                    status: 'confirmed',
                    transactionId: res.transactionId ?? '',
                    className: s.selectedClass.name,
                });
            } else {
                this.state.set({
                    status: 'error',
                    message:
                        res.error ?? 'Registration failed. Please try again.',
                    // Without a class, trying again reloads the list, which
                    // shows the new price or that it's full.
                    ...(!res.priceChanged &&
                        !res.classFull && {
                            selectedClass: s.selectedClass,
                        }),
                });
            }
        } catch {
            this.state.set({
                status: 'error',
                message: 'An unexpected error occurred. Please try again.',
                selectedClass: s.selectedClass,
            });
        }
        return this.state().status === 'confirmed';
    };

    retryFromError(): void {
        const s = this.state();
        if (s.status === 'error' && s.selectedClass) {
            this.state.set({ status: 'form', selectedClass: s.selectedClass });
        } else {
            this.loadClasses();
        }
    }

    reset(): void {
        this.nameControl.reset();
        this.emailControl.reset();
        this.#paymentMethod.set(null);
        this.loadClasses();
    }
}
