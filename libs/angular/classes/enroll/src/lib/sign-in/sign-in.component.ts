import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { SignInFormComponent } from '@sol/auth/login';
import { afterSignIn, keepAdding } from './after-sign-in';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-sign-in-step',
    imports: [SignInFormComponent],
    template: `
        <sol-sign-in-form
            title="Save your place"
            linkHint="Open it on this device to come right back with your classes."
            [linkPath]="linkPath"
            [isReturning]="params.has('returning')"
            (signedIn)="goOn()"
        />
    `,
})
export class SignInComponent {
    private readonly router = inject(Router);
    protected readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
    protected readonly linkPath = this.router.serializeUrl(
        this.router.createUrlTree(['/enroll/sign-in/finish'], {
            queryParams: keepAdding(this.params),
        })
    );

    protected goOn(): void {
        this.router.navigate(afterSignIn(this.params), { replaceUrl: true });
    }
}
