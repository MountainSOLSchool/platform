import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    inject,
    Output,
    signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { BACK_TO_TAB, SignInFormComponent } from '@sol/auth/login';
import { UserService } from '@sol/auth/user';
import { map } from 'rxjs';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatCardModule, MatIconModule, SignInFormComponent],
    selector: 'sol-class-account',
    templateUrl: './account.component.html',
    styleUrls: ['./account.component.css'],
})
export class AccountComponent {
    private readonly user$ = inject(UserService).getUser();
    private readonly user = toSignal(this.user$);

    protected readonly linkPath = `/user/login/finish?${new URLSearchParams(BACK_TO_TAB)}`;
    /** Until they've said a brand-new account is what they meant. */
    protected readonly isAsking = signal(false);
    protected readonly signedInUser = computed(() =>
        this.isAsking() ? undefined : this.user()
    );

    @Output() validityChange = this.user$.pipe(map((user) => !!user));

    constructor() {
        effect(() => {
            if (this.user() === null) this.isAsking.set(true);
        });
    }
}
