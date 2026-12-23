import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FinishSignInFormComponent } from '@sol/auth/login';
import { afterSignIn, keepAdding } from './after-sign-in';

/** Where an emailed link lands. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-finish-sign-in',
    imports: [FinishSignInFormComponent],
    template: `
        <sol-finish-sign-in-form
            (signedIn)="goOn()"
            (newLink)="signInAgain()"
            (otherEmail)="signInAgain({ returning: true })"
        />
    `,
})
export class FinishSignInComponent {
    private readonly router = inject(Router);
    private readonly params = inject(ActivatedRoute).snapshot.queryParamMap;

    protected goOn(): void {
        this.router.navigate(afterSignIn(this.params), { replaceUrl: true });
    }

    protected signInAgain(more: { returning?: true } = {}): void {
        this.router.navigate(['/enroll/sign-in'], {
            queryParams: { ...more, ...keepAdding(this.params) },
            replaceUrl: true,
        });
    }
}
