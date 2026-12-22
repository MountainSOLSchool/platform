import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { UserService } from '@sol/auth/user';
import { map } from 'rxjs';
import { afterSignIn, keepAdding } from './after-sign-in';
import { EmailFieldComponent } from './email-field.component';
import { NewAccountComponent } from './new-account.component';
import { describeProblem } from './sign-in-problem';
import { SignedIn, SignInService } from './sign-in.service';

type Screen =
    | { name: 'choose' }
    | { name: 'link sent' }
    | { name: 'new account'; email: string };

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-sign-in-step',
    imports: [
        EmailFieldComponent,
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        NewAccountComponent,
        RouterLink,
    ],
    templateUrl: './sign-in.component.html',
    styleUrl: './sign-in.css',
})
export class SignInComponent {
    private readonly signIn = inject(SignInService);
    private readonly router = inject(Router);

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

    private readonly route = inject(ActivatedRoute);
    protected readonly isReturning = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.has('returning')))
    );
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
                await this.signIn.emailLink(email, this.adding());
                this.wasResent.set(false);
                this.screen.set({ name: 'link sent' });
            });
        }
    }

    protected resend(): void {
        this.wasResent.set(false);
        this.attempt(async () => {
            await this.signIn.emailLink(this.email().trim(), this.adding());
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

    /** The parent has enrolled before, with another email. */
    protected startAgain(): void {
        this.email.set('');
        this.changeEmail();
        this.router.navigate([], {
            queryParams: { returning: true },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    private arrive({ email, isNewAccount }: SignedIn): void {
        if (isNewAccount) {
            this.screen.set({ name: 'new account', email });
        } else {
            this.router.navigate(
                afterSignIn(this.route.snapshot.queryParamMap),
                { replaceUrl: true }
            );
        }
    }

    private adding(): Record<string, string> {
        return keepAdding(this.route.snapshot.queryParamMap);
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
