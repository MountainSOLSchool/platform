import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import {
    describeProblem,
    GoogleLogoComponent,
    SignInService,
} from '@sol/auth/login';
import { UserService } from '@sol/auth/user';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [GoogleLogoComponent, MatButton],
    template: `
        <h1>Manage Account</h1>
        @if (email(); as email) {
            <p>
                You're signed in as <b>{{ email }}</b
                >.
            </p>
            @if (problem(); as message) {
                <p class="problem" role="alert">{{ message }}</p>
            }
            <section class="card">
                <h2>Google</h2>
                @if (isGoogleConnected()) {
                    <p role="status">
                        Google is connected. Use it to sign in next time.
                    </p>
                } @else {
                    <p>Sign in with one tap instead of a password or a link.</p>
                    <button
                        mat-stroked-button
                        type="button"
                        [disabled]="isWorking()"
                        (click)="connectGoogle()"
                    >
                        <sol-google-logo />Connect Google
                    </button>
                }
            </section>
            <section class="card">
                <h2>Password</h2>
                <p>
                    You don't need one. If you'd like one, we'll email you a
                    link to set or change it.
                </p>
                @if (wasSent()) {
                    <p role="status">We sent the link to {{ email }}.</p>
                } @else {
                    <button
                        mat-stroked-button
                        type="button"
                        [disabled]="isWorking()"
                        (click)="sendPasswordLink(email)"
                    >
                        Email me a password link
                    </button>
                }
            </section>
        }
    `,
    styleUrl: '../../account.css',
})
export class ManageAccountComponent {
    private readonly signIn = inject(SignInService);
    private readonly user = toSignal(inject(UserService).getUser());

    protected readonly email = computed(() => this.user()?.email);
    private readonly hasJustConnected = signal(false);
    protected readonly isGoogleConnected = computed(
        () =>
            this.hasJustConnected() ||
            !!this.user()?.providerData.some(
                ({ providerId }) => providerId === 'google.com'
            )
    );
    protected readonly wasSent = signal(false);
    protected readonly isWorking = signal(false);
    protected readonly problem = signal<string | undefined>(undefined);

    protected connectGoogle(): Promise<void> {
        return this.attempt(async () => {
            await this.signIn.connectGoogle();
            this.hasJustConnected.set(true);
        });
    }

    protected sendPasswordLink(email: string): Promise<void> {
        return this.attempt(async () => {
            await this.signIn.emailPasswordLink(email);
            this.wasSent.set(true);
        });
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
