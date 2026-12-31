import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    Injector,
    input,
    OnInit,
    output,
    signal,
    viewChildren,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { type Client, type HostedFields, hostedFields } from 'braintree-web';
import {
    codeOf,
    type PaymentMethod,
    withinTime,
} from '../payment-collector/braintree-connection';

type FieldName = 'number' | 'expirationDate' | 'cvv' | 'postalCode';
type FieldEvent = ReturnType<HostedFields['getState']> & { emittedBy: string };

interface Field {
    name: FieldName;
    label: string;
    placeholder?: string;
    empty: string;
    wrong: string;
}

const NUMBER: Field = {
    name: 'number',
    label: 'Card number',
    empty: 'Enter the card number.',
    wrong: "That card number isn't right.",
};
const EXPIRATION: Field = {
    name: 'expirationDate',
    label: 'Expiration date',
    placeholder: 'MM/YY',
    empty: 'Enter the expiration date.',
    wrong: "That date isn't right, or has passed.",
};
/** Asked for when Braintree's settings say so. */
const CHALLENGES: Record<string, Field> = {
    cvv: {
        name: 'cvv',
        label: 'Security code',
        empty: 'Enter the security code.',
        wrong: "That security code isn't right.",
    },
    postal_code: {
        name: 'postalCode',
        label: 'ZIP code',
        empty: 'Enter the ZIP code.',
        wrong: "That ZIP code isn't right.",
    },
};
const UNSUPPORTED = "We can't take this kind of card. Try another one.";
/** Braintree's settings use other names for these. */
const BRAND_IN_SETTINGS: Record<string, string> = {
    Mastercard: 'MasterCard',
    'Diners Club': 'Discover',
};
/** A long card number can look finished partway through. */
const TYPING_PAUSE_MS = 150;

/**
 * Boxes for a new card. Each is Braintree's own page in a frame, so the
 * numbers never reach ours. Gives the card as soon as it's all filled in.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-card-fields',
    imports: [MatButton],
    templateUrl: './card-fields.component.html',
    styleUrl: './card-fields.component.css',
})
export class CardFieldsComponent implements OnInit {
    private readonly injector = inject(Injector);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    private readonly destroyRef = inject(DestroyRef);

    readonly client = input.required<Client>();
    /** Keep the card on the family's account for next time. */
    readonly isSaved = input.required<boolean>();
    readonly card = output<PaymentMethod>();

    private readonly settings = computed(
        () => this.client().getConfiguration().gatewayConfiguration
    );
    protected readonly fields = computed(() => [
        NUMBER,
        EXPIRATION,
        ...Object.entries(CHALLENGES).flatMap(([challenge, field]) =>
            this.settings().challenges.includes(challenge) ? [field] : []
        ),
    ]);
    protected readonly status = signal<
        'loading' | 'ready' | 'checking' | 'failed'
    >('loading');
    protected readonly problems = signal<Partial<Record<FieldName, string>>>(
        {}
    );
    protected readonly cardProblem = signal<string | undefined>(undefined);
    private readonly isFilledIn = signal(false);
    /** Filled in, though Braintree may still be turning it into a payment. */
    readonly hasDetails = computed(
        () => this.isFilledIn() && !this.cardProblem()
    );

    private readonly boxes = viewChildren<ElementRef<HTMLElement>>('box');
    private readonly left = new Set<FieldName>();
    private hosted: HostedFields | undefined;
    private typing: ReturnType<typeof setTimeout> | undefined;

    constructor() {
        this.destroyRef.onDestroy(() => {
            clearTimeout(this.typing);
            void this.hosted?.teardown().catch(() => undefined);
        });
    }

    ngOnInit(): void {
        this.open();
    }

    protected open(): void {
        this.status.set('loading');
        afterNextRender(() => void this.createFields(), {
            injector: this.injector,
        });
    }

    protected async tokenize(): Promise<void> {
        clearTimeout(this.typing);
        if (!this.hosted || this.status() !== 'ready') return;
        this.status.set('checking');
        this.cardProblem.set(undefined);
        try {
            const { nonce, type, details } = await this.hosted.tokenize({
                vault: this.isSaved(),
            });
            if (this.destroyRef.destroyed) return;
            this.left.clear();
            for (const { name } of this.fields()) void this.hosted.clear(name);
            this.isFilledIn.set(false);
            this.card.emit({ nonce, type, details });
        } catch (error) {
            this.cardProblem.set(describe(codeOf(error)));
        } finally {
            this.status.set('ready');
        }
    }

    private async createFields(): Promise<void> {
        const { color } = getComputedStyle(this.host.nativeElement);
        const creating = hostedFields.create({
            client: this.client(),
            styles: {
                input: {
                    // Smaller, and an iPhone zooms in on it.
                    'font-size': '17px',
                    'font-family': 'system-ui, sans-serif',
                    color,
                },
                '::placeholder': { color: '#666666' },
            },
            fields: Object.fromEntries(
                this.fields().map(({ name, label, placeholder }, index) => [
                    name,
                    {
                        container: this.boxes()[index].nativeElement,
                        internalLabel: label,
                        iframeTitle: label,
                        placeholder,
                    },
                ])
            ),
        });
        try {
            this.hosted = await withinTime(creating);
        } catch (error) {
            console.warn('The card form did not load', error);
            creating.then((late) => late.teardown()).catch(() => undefined);
            this.status.set('failed');
            return;
        }
        if (this.destroyRef.destroyed) {
            void this.hosted.teardown().catch(() => undefined);
            return;
        }
        const { hosted } = this;
        for (const { name } of this.fields()) {
            void hosted.setAttribute({
                field: name,
                attribute: 'aria-required',
                value: true,
            });
        }
        hosted.on('focus', (event) => this.entered(event));
        hosted.on('blur', (event) => this.leave(event));
        hosted.on('notEmpty', ({ emittedBy }) =>
            this.setProblem(emittedBy as FieldName, undefined)
        );
        hosted.on('validityChange', (event) => this.change(event));
        hosted.on('inputSubmitRequest', () => {
            if (this.isFilledIn()) void this.tokenize();
        });
        this.status.set('ready');
    }

    /** Moving on is when to mention a box they skipped. */
    private entered({ emittedBy, fields }: FieldEvent): void {
        for (const { name, empty } of this.fields()) {
            if (
                name !== emittedBy &&
                this.left.has(name) &&
                fields[name].isEmpty
            )
                this.setProblem(name, empty);
        }
    }

    private leave(event: FieldEvent): void {
        const name = event.emittedBy as FieldName;
        this.left.add(name);
        const { isEmpty, isValid } = event.fields[name];
        const field = this.fields().find((field) => field.name === name);
        if (!isEmpty && !isValid) this.setProblem(name, field?.wrong);
        else if (name === 'number' && isValid && !this.isAccepted(event))
            this.setProblem(name, UNSUPPORTED);
        this.settle(event);
    }

    private change(event: FieldEvent): void {
        const name = event.emittedBy as FieldName;
        if (event.fields[name].isPotentiallyValid)
            this.setProblem(name, undefined);
        if (this.status() === 'ready') this.cardProblem.set(undefined);
        this.settle(event);
    }

    private settle(event: FieldEvent): void {
        clearTimeout(this.typing);
        this.isFilledIn.set(
            this.fields().every(({ name }) => event.fields[name].isValid) &&
                this.isAccepted(event)
        );
        if (
            this.hasDetails() &&
            // Three digits of a ZIP code already count as valid.
            !event.fields.postalCode?.isFocused
        )
            this.typing = setTimeout(
                () => void this.tokenize(),
                TYPING_PAUSE_MS
            );
    }

    private isAccepted({ cards }: FieldEvent): boolean {
        const brand = cards[0]?.niceType;
        return this.settings().creditCards.supportedCardTypes.includes(
            BRAND_IN_SETTINGS[brand] ?? brand
        );
    }

    /** Shown under the box, and read out inside it. */
    private setProblem(field: FieldName, message: string | undefined): void {
        if (this.problems()[field] === message) return;
        this.problems.update((problems) => ({ ...problems, [field]: message }));
        this.hosted?.setMessage({ field, message: message ?? '' });
        if (message) {
            void this.hosted?.setAttribute({
                field,
                attribute: 'aria-invalid',
                value: true,
            });
        } else {
            void this.hosted?.removeAttribute({
                field,
                attribute: 'aria-invalid',
            });
        }
    }
}

function describe(code: string): string {
    switch (code) {
        case 'HOSTED_FIELDS_TOKENIZATION_NETWORK_ERROR':
            return "We couldn't check the card. Make sure you're online, then try again.";
        case 'HOSTED_FIELDS_TOKENIZATION_FAIL_ON_DUPLICATE':
            return 'This card is already saved. Choose it above.';
        default:
            return "That card didn't work. Check the details and try again.";
    }
}
