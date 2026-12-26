import {
    ChangeDetectionStrategy,
    Component,
    effect,
    ElementRef,
    inject,
    input,
    linkedSignal,
    resource,
    signal,
    viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { PaymentService } from '../../services/payment.service';
import { ChargeWallet, findWallet } from './wallets';

/**
 * Apple Pay or Google Pay, whichever this device has. Shows nothing when it
 * has neither. Approving the sheet pays: there's no second button.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-wallet-button',
    templateUrl: './wallet-button.component.html',
    styleUrl: './wallet-button.component.css',
})
export class WalletButtonComponent {
    private readonly payments = inject(PaymentService);

    readonly total = input.required<number | undefined>();
    readonly charge = input.required<ChargeWallet>();
    /** What to finish first. Said on a tap, in place of opening the sheet. */
    readonly missing = input<string>();
    readonly disabled = input(false);

    protected readonly wallet = resource({
        // Wallet cards aren't saved, so this never needs the family's account.
        loader: async () =>
            findWallet(await firstValueFrom(this.payments.getToken(true))),
    });
    protected readonly isOpen = signal(false);
    /** Starts over when they've filled in what was missing. */
    protected readonly problem = linkedSignal<string | undefined>(() => {
        this.missing();
        return undefined;
    });
    private readonly googleButton =
        viewChild<ElementRef<HTMLElement>>('googleButton');

    constructor() {
        effect(() => {
            const button =
                this.wallet.hasValue() &&
                this.wallet.value()?.drawButton?.(() => this.open());
            if (button) {
                this.googleButton()?.nativeElement.replaceChildren(button);
            }
        });
    }

    protected async open(): Promise<void> {
        const wallet = this.wallet.value();
        const total = this.total();
        if (!wallet || this.isOpen() || this.disabled()) return;
        this.problem.set(this.missing());
        if (this.missing() || !total) return;
        this.isOpen.set(true);
        let isCharging = false;
        try {
            await wallet.open(total, (payment, total) => {
                isCharging = true;
                return this.charge()(payment, total);
            });
        } catch (error) {
            console.warn('Wallet payment failed', error);
            this.problem.set(
                isCharging
                    ? "We can't tell if your payment went through. Check your email for a receipt before you try again."
                    : "That didn't work, and you haven't been charged. Try again, or pay another way below."
            );
        } finally {
            this.isOpen.set(false);
        }
    }
}
