import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    linkedSignal,
} from '@angular/core';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatError, MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { SemesterClass } from '@sol/classes/domain';
import { isWithinRange, suggestedAmounts } from '../basket';
import { money } from '../describe-class';
import { EnrollStore } from '../enroll.store';

/** Choices that come with a picked class: its sliding price and add-ons. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-class-extras',
    imports: [MatCheckbox, MatError, MatFormField, MatInput, MatLabel],
    template: `
        @if (class().paymentRange; as range) {
            <fieldset>
                <legend>
                    <b>Pay what works for you.</b> Any amount from
                    {{ money(range.lowest) }} to {{ money(range.highest) }}.
                </legend>
                <div class="amounts">
                    @for (suggestion of suggestions(); track suggestion) {
                        <button
                            type="button"
                            [attr.aria-pressed]="suggestion === amount()"
                            (click)="choose(suggestion)"
                        >
                            {{ money(suggestion) }}
                        </button>
                    }
                </div>
                <mat-form-field appearance="outline" subscriptSizing="dynamic">
                    <mat-label>Or another amount ($)</mat-label>
                    <input
                        matInput
                        inputmode="decimal"
                        autocomplete="off"
                        [value]="other()"
                        [attr.aria-invalid]="!!problem()"
                        (input)="typed($event)"
                    />
                </mat-form-field>
                @if (problem(); as message) {
                    <mat-error role="alert">{{ message }}</mat-error>
                }
            </fieldset>
        }
        @if (class().additionalOptions?.length) {
            <fieldset>
                <legend><b>Add-ons</b> (optional)</legend>
                @for (option of class().additionalOptions; track option.id) {
                    <mat-checkbox
                        [checked]="isChosen(option.id)"
                        (change)="store.toggleOption(class().id, option.id)"
                    >
                        {{ option.description }}, {{ money(option.cost) }}
                    </mat-checkbox>
                }
            </fieldset>
        }
    `,
    styleUrl: './class-extras.component.css',
})
export class ClassExtrasComponent {
    protected readonly store = inject(EnrollStore);
    protected readonly money = money;

    readonly class = input.required<SemesterClass>();

    protected readonly suggestions = computed(() =>
        suggestedAmounts(this.class())
    );
    protected readonly amount = computed(
        () => this.store.picks()[this.class().id]?.amount ?? this.class().cost
    );
    /** What's in the box: filled only when the amount isn't a suggestion. */
    protected readonly other = linkedSignal(() =>
        this.suggestions().includes(this.amount()) ? '' : String(this.amount())
    );
    protected readonly problem = computed(() => {
        const text = this.other().trim();
        const range = this.class().paymentRange;
        return !text || !range || isWithinRange(this.class(), Number(text))
            ? undefined
            : `Enter an amount from ${money(range.lowest)} to ${money(range.highest)}. ` +
                  `Until then we'll use ${money(this.amount())}.`;
    });

    protected choose(amount: number): void {
        this.other.set('');
        this.store.setAmount(this.class().id, amount);
    }

    protected typed(event: Event): void {
        const text = (event.target as HTMLInputElement).value;
        const amount = Math.round(Number(text) * 100) / 100;
        if (text.trim() && isWithinRange(this.class(), amount)) {
            this.store.setAmount(this.class().id, amount);
        }
        this.other.set(text);
    }

    protected isChosen(optionId: string): boolean {
        return !!this.store
            .picks()
            [this.class().id]?.optionIds.includes(optionId);
    }
}
