import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { nextPage } from '@sol/auth/user';
import { SignInFormComponent } from './sign-in-form.component';

/** The main sign-in page: `/user/login` and `/user/create` are the same. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-login',
    imports: [SignInFormComponent],
    template: `
        <sol-sign-in-form
            [linkPath]="linkPath"
            [isReturning]="params.has('returning')"
            (signedIn)="goOn()"
        />
    `,
})
export class LoginComponent {
    private readonly router = inject(Router);
    protected readonly params = inject(ActivatedRoute).snapshot.queryParamMap;
    private readonly next = nextPage(this.params);
    protected readonly linkPath = `/user/login/finish?${new URLSearchParams({ next: this.next })}`;

    protected goOn(): void {
        this.router.navigateByUrl(this.next, { replaceUrl: true });
    }
}
