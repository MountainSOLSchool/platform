import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    model,
    signal,
    viewChild,
} from '@angular/core';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';

/** An email box that explains a mistake on leaving it, not while typing. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-email-field',
    imports: [MatFormField, MatInput, MatLabel],
    template: `
        <mat-form-field
            appearance="outline"
            subscriptSizing="dynamic"
            [class.wrong]="showProblem()"
        >
            <mat-label>Email</mat-label>
            <input
                #box
                matInput
                type="email"
                name="email"
                autocomplete="email"
                inputmode="email"
                autocapitalize="none"
                spellcheck="false"
                [value]="email()"
                [attr.aria-invalid]="showProblem()"
                [attr.aria-describedby]="showProblem() ? 'email-problem' : null"
                (input)="typed($event)"
                (blur)="left.set(!!email())"
            />
        </mat-form-field>
        @if (showProblem()) {
            <p id="email-problem" role="alert">
                Enter an email like name&#64;example.com
            </p>
        }
    `,
    styles: `
        mat-form-field {
            width: 100%;
            --mat-form-field-outlined-container-shape: 12px;
        }
        .wrong {
            --mat-form-field-outlined-outline-color: var(--sol-error);
        }
        p {
            margin: 6px 0 0;
            color: var(--sol-error);
            font-weight: 700;
        }
    `,
})
export class EmailFieldComponent {
    readonly email = model('');

    protected readonly left = signal(false);
    private readonly box =
        viewChild.required<ElementRef<HTMLInputElement>>('box');

    private readonly isValid = computed(() =>
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(this.email().trim())
    );
    protected readonly showProblem = computed(
        () => this.left() && !this.isValid()
    );

    /** True if the email can be used; otherwise explains and focuses the box. */
    check(): boolean {
        this.left.set(true);
        if (!this.isValid()) this.box().nativeElement.focus();
        return this.isValid();
    }

    protected typed(event: Event): void {
        this.email.set((event.target as HTMLInputElement).value);
    }
}
