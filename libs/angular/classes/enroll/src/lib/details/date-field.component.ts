import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    model,
    signal,
} from '@angular/core';
import { MatFormField } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { fieldId } from './field-id';
import type { DateQuestion } from './screen';

const PARTS = [
    { label: 'Month', position: 1, longest: 2 },
    { label: 'Day', position: 2, longest: 2 },
    { label: 'Year', position: 0, longest: 4 },
];

/** Typing a birthday is quicker than finding it on a calendar years back. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-date-field',
    imports: [MatFormField, MatInput],
    template: `
        @let id = fieldId(question().path);
        <fieldset
            [attr.aria-describedby]="describedBy()"
            (focusout)="leave($event)"
        >
            <legend>{{ question().label }}</legend>
            @if (question().hint; as hint) {
                <p class="hint" [id]="id + '-hint'">{{ hint }}</p>
            }
            <div class="parts">
                @for (part of parts; track part.label) {
                    @let partId = $first ? id : id + '-' + part.label;
                    <div [class.year]="$last">
                        <label [for]="partId">{{ part.label }}</label>
                        <mat-form-field
                            appearance="outline"
                            subscriptSizing="dynamic"
                            [class.wrong]="shownProblem()"
                        >
                            <input
                                matInput
                                inputmode="numeric"
                                autocomplete="off"
                                [id]="partId"
                                [name]="partId"
                                [attr.maxlength]="part.longest"
                                [value]="typedParts()[part.position]"
                                [attr.aria-invalid]="!!shownProblem()"
                                (input)="typed(part.position, $event)"
                            />
                        </mat-form-field>
                    </div>
                }
            </div>
            @if (shownProblem(); as message) {
                <p class="explained" [id]="id + '-problem'">{{ message }}</p>
            }
        </fieldset>
    `,
    styleUrl: './fields.css',
    styles: `
        :host {
            display: block;
        }
        .parts {
            display: flex;
            gap: 10px;
        }
        .parts > div {
            flex: 0 1 76px;
            min-width: 0;
        }
        .parts > .year {
            flex-basis: 104px;
        }
        label {
            display: block;
            margin-bottom: 4px;
            font-size: 16px;
        }
        mat-form-field {
            width: 100%;
            --mat-form-field-outlined-container-shape: 12px;
        }
        .wrong {
            --mat-form-field-outlined-outline-color: var(--sol-error);
        }
    `,
})
export class DateFieldComponent {
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

    protected readonly fieldId = fieldId;
    protected readonly parts = PARTS;

    readonly question = input.required<DateQuestion>();
    /** Year, month and day with hyphens. Any of them can still be missing. */
    readonly value = model.required<string>();
    readonly problem = input<string>();
    readonly wasTried = input(false);

    private readonly left = signal(false);

    protected readonly typedParts = computed(() => {
        const [year = '', month = '', day = ''] = this.value().split('-');
        return [year, month, day];
    });
    protected readonly shownProblem = computed(() =>
        this.wasTried() || (this.left() && this.typedParts().some(Boolean))
            ? this.problem()
            : undefined
    );
    protected readonly describedBy = computed(() => {
        const id = fieldId(this.question().path);
        return (
            [
                this.question().hint && `${id}-hint`,
                this.shownProblem() && `${id}-problem`,
            ]
                .filter(Boolean)
                .join(' ') || null
        );
    });

    protected typed(position: number, event: Event): void {
        const input = event.target as HTMLInputElement;
        const digits = input.value.replace(/\D/g, '');
        input.value = digits;
        const parts = this.typedParts().map((part, index) =>
            index === position ? digits : part
        );
        this.value.set(parts.some(Boolean) ? parts.join('-') : '');
    }

    /** Moving between the three boxes isn't leaving the question. */
    protected leave(event: FocusEvent): void {
        const next = event.relatedTarget as Node | null;
        if (!this.host.nativeElement.contains(next)) this.left.set(true);
    }
}
