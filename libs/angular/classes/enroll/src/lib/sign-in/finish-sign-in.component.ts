import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { afterSignIn, keepAdding } from './after-sign-in';
import { EmailFieldComponent } from './email-field.component';
import { NewAccountComponent } from './new-account.component';
import { describeProblem } from './sign-in-problem';
import { SignInService } from './sign-in.service';

type Screen =
    | { name: 'working' }
    /** The link was opened on another device, so we don't know the email. */
    | { name: 'ask for email' }
    | { name: 'bad link'; message: string }
    | { name: 'new account'; email: string };

/** Where an emailed link lands. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-finish-sign-in',
    imports: [EmailFieldComponent, MatButton, NewAccountComponent, RouterLink],
    template: `
        @if (newAccountEmail(); as created) {
            <sol-new-account [email]="created" (discarded)="startAgain()" />
        } @else if (badLink(); as message) {
            <h1>This link didn't work</h1>
            <p role="alert">{{ message }}</p>
            <a
                mat-flat-button
                routerLink="/enroll/sign-in"
                [queryParams]="adding"
                >Get a new link</a
            >
        } @else if (screen().name === 'ask for email') {
            <h1>One last check</h1>
            <p>Which email did we send this link to?</p>
            @if (problem(); as message) {
                <p class="problem" role="alert">{{ message }}</p>
            }
            <form novalidate (submit)="submit($event)">
                <sol-email-field [(email)]="email" />
                <button mat-flat-button type="submit" [disabled]="isWorking()">
                    Sign in
                </button>
            </form>
        } @else {
            <h1>Signing you in…</h1>
            <p role="status">This takes a moment.</p>
        }
    `,
    styleUrl: './sign-in.css',
})
export class FinishSignInComponent {
    private readonly signIn = inject(SignInService);
    private readonly router = inject(Router);
    private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
    protected readonly adding = keepAdding(this.params);

    protected readonly screen = signal<Screen>({ name: 'working' });
    protected readonly newAccountEmail = computed(() => {
        const screen = this.screen();
        return screen.name === 'new account' ? screen.email : undefined;
    });
    protected readonly badLink = computed(() => {
        const screen = this.screen();
        return screen.name === 'bad link' ? screen.message : undefined;
    });
    protected readonly email = signal('');
    protected readonly isWorking = signal(false);
    protected readonly problem = signal<string | undefined>(undefined);

    private readonly emailField = viewChild(EmailFieldComponent);

    constructor() {
        const email = this.signIn.rememberedEmail();
        if (!this.signIn.isEmailLink()) {
            this.screen.set({
                name: 'bad link',
                message: 'Part of the link is missing.',
            });
        } else if (email) {
            this.finish(email);
        } else {
            this.screen.set({ name: 'ask for email' });
        }
    }

    protected submit(event: Event): void {
        event.preventDefault();
        if (this.emailField()?.check()) this.finish(this.email().trim());
    }

    /** The parent has enrolled before, with another email. */
    protected startAgain(): void {
        this.router.navigate(['/enroll/sign-in'], {
            queryParams: { returning: true, ...this.adding },
            replaceUrl: true,
        });
    }

    private async finish(email: string): Promise<void> {
        this.problem.set(undefined);
        this.isWorking.set(true);
        try {
            const signedIn = await this.signIn.withEmailLink(email);
            if (signedIn.isNewAccount) {
                this.screen.set({ name: 'new account', email: signedIn.email });
            } else {
                await this.router.navigate(afterSignIn(this.params), {
                    replaceUrl: true,
                });
            }
        } catch (error) {
            this.explain(error);
        } finally {
            this.isWorking.set(false);
        }
    }

    private explain(error: unknown): void {
        const message = describeProblem(error) ?? '';
        const { code } = error as { code?: string };
        if (
            code === 'auth/invalid-action-code' ||
            code === 'auth/expired-action-code'
        ) {
            this.screen.set({ name: 'bad link', message });
        } else {
            this.problem.set(message);
            this.screen.set({ name: 'ask for email' });
        }
    }
}
