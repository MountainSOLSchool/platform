import {
    ChangeDetectionStrategy,
    Component,
    inject,
    signal,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FinishSignInFormComponent } from './finish-sign-in-form.component';
import { nextPage } from '@sol/auth/user';

/** For links asked for in the middle of the current enrollment. */
export const BACK_TO_TAB = { tab: 'enrollment' };

/** Where links from the main sign-in page, and the current enrollment, land. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-finish-login',
    imports: [FinishSignInFormComponent],
    template: `
        @if (isDone()) {
            <div class="done">
                <h1>You're signed in</h1>
                <p>
                    Go back to the tab where you were enrolling. Everything you
                    chose is still there.
                </p>
            </div>
        } @else {
            <sol-finish-sign-in-form
                (signedIn)="goOn()"
                (newLink)="signInAgain()"
                (otherEmail)="signInAgain({ returning: true })"
            />
        }
    `,
    styles: `
        .done {
            max-width: 480px;
            margin: 0 auto;
            padding: 24px 16px 40px;
            font-size: 17px;
        }
    `,
})
export class FinishLoginComponent {
    private readonly router = inject(Router);
    private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
    private readonly next = nextPage(this.params);

    protected readonly isDone = signal(false);

    protected goOn(): void {
        if (this.params.get('tab') === BACK_TO_TAB.tab) {
            this.isDone.set(true);
        } else {
            this.router.navigateByUrl(this.next, { replaceUrl: true });
        }
    }

    protected signInAgain(more: { returning?: true } = {}): void {
        this.router.navigate(['/user/login'], {
            queryParams: { ...more, next: this.next },
            replaceUrl: true,
        });
    }
}
