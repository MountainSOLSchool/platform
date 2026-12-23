import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    model,
    signal,
} from '@angular/core';
import { MatFormField, MatSuffix } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { formatPhone } from './answers';
import { fieldId } from './field-id';
import type { TextQuestion } from './screen';

/**
 * One typed answer. A mistake is explained on leaving the box and clears as
 * soon as it's fixed; a good answer gets a check.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-answer-field',
    imports: [MatFormField, MatIcon, MatInput, MatSuffix],
    template: `
        @let id = fieldId(question().path);
        <label [for]="id"
            >{{ question().label }}
            @if (question().isOptional) {
                <span>(optional)</span>
            }
        </label>
        @if (question().hint; as hint) {
            <p class="hint" [id]="id + '-hint'">{{ hint }}</p>
        }
        <mat-form-field
            appearance="outline"
            subscriptSizing="dynamic"
            [class.wrong]="shownProblem()"
        >
            @if (question().kind === 'long') {
                <textarea
                    matInput
                    rows="4"
                    autocomplete="off"
                    [id]="id"
                    [name]="id"
                    [value]="value()"
                    [attr.aria-invalid]="!!shownProblem()"
                    [attr.aria-describedby]="describedBy()"
                    (input)="typed($event)"
                    (blur)="leave()"
                ></textarea>
            } @else {
                <input
                    matInput
                    [id]="id"
                    [name]="id"
                    [type]="type()"
                    [value]="value()"
                    [attr.autocomplete]="question().autocomplete ?? 'off'"
                    [attr.inputmode]="question().inputmode"
                    [attr.autocapitalize]="
                        question().kind === 'email' ? 'none' : null
                    "
                    [attr.aria-invalid]="!!shownProblem()"
                    [attr.aria-describedby]="describedBy()"
                    (input)="typed($event)"
                    (change)="left.set(true)"
                    (blur)="leave()"
                />
            }
            @if (isGood()) {
                <mat-icon matSuffix aria-hidden="true">check</mat-icon>
            }
        </mat-form-field>
        @if (shownProblem(); as message) {
            <p class="explained" [id]="id + '-problem'">{{ message }}</p>
        }
    `,
    styles: `
        :host {
            display: block;
        }
        label {
            display: block;
            align-self: end;
            margin-bottom: 6px;
            font-size: 17px;
            font-weight: 700;
        }
        label span {
            font-weight: 400;
        }
        .hint {
            margin: -4px 0 6px;
            color: var(--enroll-muted);
            font-size: 15px;
        }
        mat-form-field {
            width: 100%;
            --mat-form-field-outlined-container-shape: 12px;
        }
        mat-icon {
            color: var(--sol-primary);
        }
        .wrong {
            --mat-form-field-outlined-outline-color: var(--sol-error);
        }
        .explained {
            margin: 6px 0 0;
            color: var(--sol-error);
            font-size: 16px;
            font-weight: 700;
        }
    `,
})
export class AnswerFieldComponent {
    protected readonly fieldId = fieldId;

    readonly question = input.required<TextQuestion>();
    readonly value = model.required<string>();
    readonly problem = input<string>();
    /** After trying to continue, blanks are explained too. */
    readonly wasTried = input(false);

    protected readonly left = signal(false);

    protected readonly type = computed(() => {
        const { kind } = this.question();
        return kind === 'phone' ? 'tel' : (kind ?? 'text');
    });
    protected readonly shownProblem = computed(() =>
        this.wasTried() || (this.left() && this.value().trim())
            ? this.problem()
            : undefined
    );
    protected readonly isGood = computed(
        () => this.left() && !!this.value().trim() && !this.problem()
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

    protected typed(event: Event): void {
        this.value.set(
            (event.target as HTMLInputElement | HTMLTextAreaElement).value
        );
    }

    protected leave(): void {
        this.left.set(true);
        if (this.question().kind === 'phone') {
            const formatted = formatPhone(this.value());
            if (formatted !== this.value()) this.value.set(formatted);
        }
    }
}
