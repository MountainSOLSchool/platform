import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { CheckInstructions } from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';

/** Who checks are made out to, and where they're sent. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-check-instructions',
    imports: [
        MatButton,
        MatCard,
        MatCardContent,
        MatFormField,
        MatHint,
        MatInput,
        MatLabel,
    ],
    template: `
        <mat-card>
            <mat-card-content>
                <h2>What families are told</h2>
                <p>
                    Shown when they enroll, in their confirmation and in
                    reminders. Leave either one empty to stop families from
                    choosing a check.
                </p>
                <form (submit)="save($event)">
                    <mat-form-field appearance="outline">
                        <mat-label>Make checks out to</mat-label>
                        <input
                            matInput
                            maxlength="300"
                            [value]="payTo()"
                            (input)="payTo.set($any($event.target).value)"
                        />
                    </mat-form-field>
                    <mat-form-field appearance="outline">
                        <mat-label>Mail checks to</mat-label>
                        <textarea
                            matInput
                            rows="3"
                            maxlength="300"
                            [value]="mailTo()"
                            (input)="mailTo.set($any($event.target).value)"
                        ></textarea>
                        <mat-hint>The full mailing address</mat-hint>
                    </mat-form-field>
                    <button
                        mat-stroked-button
                        type="submit"
                        [disabled]="!isChanged() || status() === 'saving'"
                    >
                        Save
                    </button>
                    @if (status() === 'saved' && !isChanged()) {
                        <span role="status">Saved.</span>
                    } @else if (status() === 'failed') {
                        <span class="error" role="alert"
                            >That didn't save. Try again.</span
                        >
                    }
                </form>
            </mat-card-content>
        </mat-card>
    `,
    styles: `
        :host {
            display: block;
        }
        mat-form-field {
            width: 100%;
            margin-bottom: 0.75rem;
        }
        .error {
            color: var(--sol-error);
        }
    `,
})
export class CheckInstructionsComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    readonly instructions = input.required<CheckInstructions>();
    readonly saved = output();

    protected readonly payTo = linkedSignal(() => this.instructions().payTo);
    protected readonly mailTo = linkedSignal(() => this.instructions().mailTo);
    protected readonly status = signal<
        'editing' | 'saving' | 'saved' | 'failed'
    >('editing');
    protected readonly isChanged = computed(
        () =>
            this.payTo().trim() !== this.instructions().payTo ||
            this.mailTo().trim() !== this.instructions().mailTo
    );

    protected async save(event: Event): Promise<void> {
        event.preventDefault();
        this.status.set('saving');
        try {
            await firstValueFrom(
                requestOrThrow(this.functions, 'checks/saveCheckInstructions', {
                    payTo: this.payTo().trim(),
                    mailTo: this.mailTo().trim(),
                })
            );
            this.status.set('saved');
            this.saved.emit();
        } catch {
            this.status.set('failed');
        }
    }
}
