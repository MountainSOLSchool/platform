import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    linkedSignal,
    OnInit,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { outputFromObservable, toObservable } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { SkeletonComponent } from '@sol/angular/skeleton';
import { firstValueFrom } from 'rxjs';
import { PaymentService } from '../../services/payment.service';
import { CardFieldsComponent } from '../card-fields/card-fields.component';
import {
    type BraintreeConnection,
    type Card,
    connect,
    type PaymentDetails,
    type PaymentMethod,
    type VenmoAccounts,
    withinTime,
} from './braintree-connection';
import { RemoveCardDialogComponent } from './remove-card-dialog.component';

export interface CollectedPayment {
    nonce: string;
    deviceData: string;
    paymentDetails: PaymentDetails;
    type: string;
}

const NEW_CARD = 'new-card';
const VENMO = 'venmo';

/** A saved card, a new card or Venmo, turned into something we can charge. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-payment-collector',
    imports: [
        CardFieldsComponent,
        MatButton,
        MatRadioButton,
        MatRadioGroup,
        SkeletonComponent,
    ],
    templateUrl: './payment-collector.component.html',
    styleUrl: './payment-collector.component.css',
})
export class PaymentCollectorComponent implements OnInit {
    private readonly payments = inject(PaymentService);
    private readonly dialog = inject(MatDialog);
    private readonly injector = inject(Injector);
    private readonly destroyRef = inject(DestroyRef);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Change it after a payment fails: payment details work only once. */
    readonly randomValueThatResetsPaymentCollector = input<string>();
    /** Nothing is saved, or shown from before. Read once, at the start. */
    readonly anonymous = input(false);
    readonly paymentMethods = input<string[]>(['card', 'venmo']);

    protected readonly NEW_CARD = NEW_CARD;
    protected readonly VENMO = VENMO;
    protected readonly status = signal<'loading' | 'ready' | 'failed'>(
        'loading'
    );
    protected readonly connection = signal<BraintreeConnection | undefined>(
        undefined
    );
    protected readonly isRefreshing = signal(false);
    protected readonly cards = signal<Array<Card>>([]);
    protected readonly removalProblem = signal(false);
    /** A card's nonce, `NEW_CARD` or `VENMO`. */
    protected readonly choice = signal<string | undefined>(undefined);
    protected readonly offersVenmo = computed(
        () =>
            !!this.connection()?.offersVenmo &&
            this.paymentMethods().includes(VENMO)
    );
    protected readonly hasChoices = computed(
        () => this.cards().length > 0 || this.offersVenmo()
    );
    protected readonly venmoStatus = signal<
        'loading' | 'ready' | 'open' | 'failed'
    >('loading');
    protected readonly venmoProblem = signal(false);
    protected readonly venmoAccount = signal<PaymentMethod | undefined>(
        undefined
    );
    private venmo: VenmoAccounts | undefined;
    /** Not before it's looked at: frames can load badly while hidden. */
    protected readonly hasSeenCardFields = linkedSignal<
        string | undefined,
        boolean
    >({
        source: this.choice,
        computation: (choice, previous) =>
            !!previous?.value || choice === NEW_CARD,
    });

    private readonly chosen = computed(() =>
        this.choice() === VENMO
            ? this.venmoAccount()
            : this.cards().find(({ nonce }) => nonce === this.choice())
    );
    private readonly collected = computed<CollectedPayment | undefined>(() => {
        const chosen = this.chosen();
        const deviceData = this.connection()?.deviceData;
        return chosen && deviceData
            ? {
                  nonce: chosen.nonce,
                  deviceData,
                  paymentDetails: chosen.details,
                  type: chosen.type,
              }
            : undefined;
    });
    /** Undefined while there's nothing to pay with. */
    readonly paymentMethod = outputFromObservable(toObservable(this.collected));

    private readonly cardFields = viewChild(CardFieldsComponent);

    constructor() {
        effect(() => {
            this.randomValueThatResetsPaymentCollector();
            untracked(() => {
                if (this.status() === 'ready') void this.startOver();
            });
        });
        this.destroyRef.onDestroy(() => this.venmo?.close());
    }

    ngOnInit(): void {
        void this.open();
    }

    /** Filled in, though Braintree may still be turning it into a payment. */
    hasDetails(): boolean {
        return (
            !!this.chosen() ||
            (this.choice() === NEW_CARD && !!this.cardFields()?.hasDetails())
        );
    }

    protected nameOf({ details }: Card): string {
        return `${details.cardType ?? 'Card'} ending in ${details.lastFour}`;
    }

    protected async open(): Promise<void> {
        this.status.set('loading');
        try {
            const connection = await withinTime(
                firstValueFrom(this.payments.getToken(this.anonymous())).then(
                    connect
                )
            );
            if (this.destroyRef.destroyed) return;
            this.connection.set(connection);
            await this.startOver();
            this.status.set('ready');
        } catch (error) {
            console.warn('The payment form did not load', error);
            this.status.set('failed');
            return;
        }
        if (this.offersVenmo()) void this.openVenmo();
    }

    protected addCard(card: PaymentMethod): void {
        const isSaved = !this.anonymous();
        this.cards.update((cards) => [
            { ...card, canRemove: isSaved },
            ...(isSaved ? cards : []),
        ]);
        // They may have picked something else in the meantime.
        if (this.choice() !== NEW_CARD) return;
        this.choice.set(card.nonce);
        // The box they typed in is gone. Safari still calls it focused.
        const { activeElement } = document;
        if (
            activeElement === document.body ||
            this.host.nativeElement.contains(activeElement)
        )
            this.focusChoice();
    }

    protected remove(card: Card): void {
        this.dialog
            .open(RemoveCardDialogComponent, { data: this.nameOf(card) })
            .afterClosed()
            .subscribe((isSure) => {
                if (isSure) void this.removeForGood(card);
            });
    }

    protected async askVenmo(): Promise<void> {
        if (!this.venmo || this.venmoStatus() !== 'ready') return;
        this.venmoStatus.set('open');
        this.venmoProblem.set(false);
        try {
            this.venmoAccount.set(await this.venmo.ask());
        } catch (error) {
            console.warn('Venmo failed', error);
            this.venmoProblem.set(true);
        } finally {
            this.venmoStatus.set('ready');
        }
    }

    /** Asks for the saved cards again, because their nonces work only once. */
    private async startOver(): Promise<void> {
        const connection = this.connection();
        if (!connection) return;
        this.choice.set(undefined);
        this.venmoAccount.set(undefined);
        this.removalProblem.set(false);
        this.isRefreshing.set(true);
        try {
            this.cards.set(
                this.anonymous()
                    ? []
                    : await withinTime(connection.savedCards())
            );
        } catch (error) {
            console.warn('Saved cards did not load', error);
            this.cards.set([]);
        }
        this.isRefreshing.set(false);
        this.chooseNewCardIfAlone();
    }

    /** Never picks a saved card for them. */
    private chooseNewCardIfAlone(): void {
        if (!this.choice() && this.cards().length === 0)
            this.choice.set(NEW_CARD);
    }

    private async removeForGood(card: Card): Promise<void> {
        this.removalProblem.set(false);
        this.isRefreshing.set(true);
        try {
            await this.connection()?.removeCard(card);
            this.cards.update((cards) => cards.filter((c) => c !== card));
            if (this.choice() === card.nonce) this.choice.set(undefined);
            this.chooseNewCardIfAlone();
            this.focusChoice();
        } catch (error) {
            console.warn('The card was not removed', error);
            this.removalProblem.set(true);
        } finally {
            this.isRefreshing.set(false);
        }
    }

    private async openVenmo(): Promise<void> {
        const connection = this.connection();
        if (!connection) return;
        try {
            this.venmo = await withinTime(connection.openVenmo());
            if (this.destroyRef.destroyed) {
                this.venmo.close();
                return;
            }
            this.venmoStatus.set('ready');
        } catch (error) {
            console.warn('Venmo did not load', error);
            this.venmoStatus.set('failed');
            return;
        }
        try {
            const account = await this.venmo.returned();
            if (account) {
                this.venmoAccount.set(account);
                this.choice.set(VENMO);
            }
        } catch (error) {
            console.warn('Venmo failed', error);
            this.choice.set(VENMO);
            this.venmoProblem.set(true);
        }
    }

    /** What had the focus is gone. */
    private focusChoice(): void {
        afterNextRender(
            () =>
                this.host.nativeElement
                    .querySelector<HTMLElement>(
                        'input[type=radio]:checked, input[type=radio]'
                    )
                    ?.focus(),
            { injector: this.injector }
        );
    }
}
