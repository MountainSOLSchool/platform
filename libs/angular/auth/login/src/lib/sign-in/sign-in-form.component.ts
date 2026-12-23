import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    model,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { UserService } from '@sol/auth/user';
import { EmailFieldComponent } from './email-field.component';
import { GoogleLogoComponent } from './google-logo.component';
import { NewAccountComponent } from './new-account.component';
import { describeProblem } from './sign-in-problem';
import { SignedIn, SignInService } from './sign-in.service';

type Screen =
    | { name: 'choose' }
    | { name: 'link sent' }
    | { name: 'new account'; email: string };

/** Every way to sign in or start an account. The page decides what's next. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-sign-in-form',
    imports: [
        EmailFieldComponent,
        GoogleLogoComponent,
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        NewAccountComponent,
    ],
    templateUrl: './sign-in-form.component.html',
    styleUrl: './sign-in.css',
})
export class SignInFormComponent {
    private readonly signIn = inject(SignInService);

    readonly title = input('Sign in');
    /** Where emailed links open: a page with `FinishSignInFormComponent`. */
    readonly linkPath = input.required<string>();
    readonly linkHint = input('Open it on this device to sign in.');
    /** They've enrolled before, and just signed in with another email. */
    readonly isReturning = model(false);
    /** Signed in, and sure it's the account they want. */
    readonly signedIn = output();

    protected readonly screen = signal<Screen>({ name: 'choose' });
    protected readonly newAccountEmail = computed(() => {
        const screen = this.screen();
        return screen.name === 'new account' ? screen.email : undefined;
    });
    protected readonly email = signal('');
    protected readonly usePassword = signal(false);
    protected readonly isWorking = signal(false);
    protected readonly wasResent = signal(false);
    protected readonly problem = signal<string | undefined>(undefined);

    /** True once the emailed link is opened in another tab of this browser. */
    protected readonly isSignedIn = toSignal(inject(UserService).isLoggedIn(), {
        initialValue: false,
    });

    private readonly emailField = viewChild(EmailFieldComponent);
    /** Read on submit, so the password is never kept in state. */
    private readonly passwordBox =
        viewChild<ElementRef<HTMLInputElement>>('passwordBox');

    /**
     * Nothing is disabled meanwhile: Firebase takes up to ten seconds to notice
     * a closed Google window, and the parent may want another way in.
     */
    protected async withGoogle(): Promise<void> {
        this.problem.set(undefined);
        try {
            this.arrive(await this.signIn.withGoogle());
        } catch (error) {
            this.problem.set(describeProblem(error));
        }
    }

    protected submit(event: Event): void {
        event.preventDefault();
        if (!this.emailField()?.check()) return;
        const email = this.email().trim();
        if (this.usePassword()) {
            const password = this.passwordBox()?.nativeElement.value;
            if (!password) {
                this.problem.set('Enter your password.');
                return;
            }
            this.attempt(async () =>
                this.arrive(await this.signIn.withPassword(email, password))
            );
        } else {
            this.attempt(async () => {
                await this.signIn.emailLink(email, this.linkPath());
                this.wasResent.set(false);
                this.screen.set({ name: 'link sent' });
            });
        }
    }

    protected resend(): void {
        this.wasResent.set(false);
        this.attempt(async () => {
            await this.signIn.emailLink(this.email().trim(), this.linkPath());
            this.wasResent.set(true);
        });
    }

    protected togglePassword(): void {
        this.problem.set(undefined);
        this.usePassword.update((usePassword) => !usePassword);
    }

    protected changeEmail(): void {
        this.problem.set(undefined);
        this.screen.set({ name: 'choose' });
    }

    /** The link was opened in another tab, which may not have an answer yet. */
    protected carryOn(): void {
        const email = this.signIn.unconfirmedNewAccount();
        if (email) this.screen.set({ name: 'new account', email });
        else this.signedIn.emit();
    }

    /** The parent has enrolled before, with another email. */
    protected startAgain(): void {
        this.email.set('');
        this.changeEmail();
        this.isReturning.set(true);
    }

    private arrive({ email, isNewAccount }: SignedIn): void {
        if (isNewAccount) {
            this.screen.set({ name: 'new account', email });
        } else {
            this.signedIn.emit();
        }
    }

    private async attempt(action: () => Promise<void>): Promise<void> {
        this.problem.set(undefined);
        this.isWorking.set(true);
        try {
            await action();
        } catch (error) {
            this.problem.set(describeProblem(error));
        } finally {
            this.isWorking.set(false);
        }
    }
}
