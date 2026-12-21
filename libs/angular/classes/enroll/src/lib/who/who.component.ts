import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { Router, RouterLink } from '@angular/router';
import { UserService } from '@sol/auth/user';
import { describeProblem } from '../sign-in/sign-in-problem';
import { SignInService } from '../sign-in/sign-in.service';

/** Signed in. Choosing children comes next (#392, #393). */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-who-step',
    imports: [MatButton, RouterLink],
    template: `
        <h1>You're signed in</h1>
        <p>
            As <b>{{ user()?.email }}</b
            >.
        </p>
        @if (problem(); as message) {
            <p class="problem" role="alert">{{ message }}</p>
        }
        @if (isConnected()) {
            <p class="notice" role="status">
                Google is connected. Use it to sign in next time.
            </p>
        } @else if (canConnectGoogle()) {
            <p class="muted">Want one-tap sign-in next time?</p>
            <button
                mat-stroked-button
                type="button"
                [disabled]="isWorking()"
                (click)="connectGoogle()"
            >
                Connect Google
            </button>
        }
        <button mat-button type="button" (click)="signOut()">
            Not you? Sign out
        </button>
        <p class="notice">
            <b>We're still building the rest.</b> Your classes are saved on this
            device. To enroll today, use our current enrollment page.
        </p>
        <a mat-flat-button routerLink="/classes/enrollment"
            >Go to current enrollment</a
        >
    `,
    styleUrl: '../sign-in/sign-in.css',
})
export class WhoComponent {
    private readonly signIn = inject(SignInService);
    private readonly router = inject(Router);

    protected readonly user = toSignal(inject(UserService).getUser());
    protected readonly isConnected = signal(false);
    protected readonly isWorking = signal(false);
    protected readonly problem = signal<string | undefined>(undefined);
    protected readonly canConnectGoogle = computed(
        () =>
            !this.user()?.providerData.some(
                ({ providerId }) => providerId === 'google.com'
            )
    );

    protected async connectGoogle(): Promise<void> {
        this.problem.set(undefined);
        this.isWorking.set(true);
        try {
            await this.signIn.connectGoogle();
            this.isConnected.set(true);
        } catch (error) {
            this.problem.set(describeProblem(error));
        } finally {
            this.isWorking.set(false);
        }
    }

    protected async signOut(): Promise<void> {
        await this.signIn.signOut();
        await this.router.navigate(['/enroll/sign-in'], { replaceUrl: true });
    }
}
