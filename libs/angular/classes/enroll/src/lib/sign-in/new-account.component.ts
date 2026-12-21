import {
    ChangeDetectionStrategy,
    Component,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { Router } from '@angular/router';
import { describeProblem } from './sign-in-problem';
import { SignInService } from './sign-in.service';

/**
 * Asked once, when signing in just created an account. A returning parent who
 * used another email would otherwise start over with none of their children.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-new-account',
    imports: [MatButton],
    template: `
        <h1>Is this your first time?</h1>
        <p>
            We don't have a Mountain SOL account for <b>{{ email() }}</b> yet.
        </p>
        @if (problem(); as message) {
            <p class="problem" role="alert">{{ message }}</p>
        }
        <button mat-flat-button type="button" (click)="isNew()">
            Yes, I'm new
        </button>
        <button
            mat-stroked-button
            type="button"
            [disabled]="isWorking()"
            (click)="hasAnother()"
        >
            No, I've enrolled before
        </button>
    `,
    styleUrl: './sign-in.css',
    // Shown inside a page that already has these margins.
    styles: ':host:host { padding: 0; }',
})
export class NewAccountComponent {
    private readonly signIn = inject(SignInService);
    private readonly router = inject(Router);

    readonly email = input.required<string>();
    /** The account is gone; time to sign in with the other email. */
    readonly discarded = output();

    protected readonly isWorking = signal(false);
    protected readonly problem = signal<string | undefined>(undefined);

    protected isNew(): void {
        this.router.navigate(['/enroll/who'], { replaceUrl: true });
    }

    protected async hasAnother(): Promise<void> {
        this.isWorking.set(true);
        try {
            await this.signIn.discardNewAccount();
            this.discarded.emit();
        } catch (error) {
            this.problem.set(describeProblem(error));
        } finally {
            this.isWorking.set(false);
        }
    }
}
