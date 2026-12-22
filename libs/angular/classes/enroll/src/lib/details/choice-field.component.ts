import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    model,
} from '@angular/core';
import { fieldId } from './field-id';
import type { ChoiceQuestion } from './screen';

/** One answer from a few, all in view. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-choice-field',
    template: `
        @let id = fieldId(question().path);
        <fieldset
            [attr.aria-describedby]="shownProblem() ? id + '-problem' : null"
        >
            <legend>{{ question().label }}</legend>
            @if (question().hint; as hint) {
                <p class="hint">{{ hint }}</p>
            }
            <div class="choices">
                @for (option of question().options; track option.value) {
                    <button
                        type="button"
                        [id]="$first ? id : id + '-' + $index"
                        [class.short]="option.label.length < 4"
                        [attr.aria-pressed]="value() === option.value"
                        (click)="value.set(option.value)"
                    >
                        {{ option.label }}
                    </button>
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
        .choices .short {
            flex-basis: 88px;
        }
    `,
})
export class ChoiceFieldComponent {
    protected readonly fieldId = fieldId;

    readonly question = input.required<ChoiceQuestion>();
    readonly value = model.required<unknown>();
    readonly problem = input<string>();
    readonly wasTried = input(false);

    protected readonly shownProblem = computed(() =>
        this.wasTried() ? this.problem() : undefined
    );
}
