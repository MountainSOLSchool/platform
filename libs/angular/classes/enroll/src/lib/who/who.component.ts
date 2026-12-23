import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import {
    describeProblem,
    GoogleLogoComponent,
    SignInService,
} from '@sol/auth/login';
import { UserService } from '@sol/auth/user';
import type { FamilyChild } from '@sol/student/domain';
import { describeChild } from '../details/child-screens';
import { DetailsLoadingComponent } from '../details/details-loading.component';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';
import { findUnassigned, takersOf } from '../pay/order';

/** Which children this enrollment is for. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-who-step',
    imports: [
        DetailsLoadingComponent,
        GoogleLogoComponent,
        MatButton,
        MatIcon,
        RouterLink,
    ],
    template: `
        @if (!store.loaded.hasValue()) {
            <sol-details-loading />
        } @else {
            <div class="page">
                <h1>Who's going?</h1>
                <p class="intro">
                    @if (store.children().length > 0) {
                        Choose everyone you're enrolling. You'll only pay once.
                    } @else {
                        Add everyone you're enrolling. You'll only pay once.
                    }
                </p>
                @if (problem(); as message) {
                    <p class="problems" role="alert">{{ message }}</p>
                }
                @for (child of store.children(); track child.id) {
                    <div class="child">
                        <button
                            type="button"
                            role="checkbox"
                            [attr.aria-checked]="isGoing(child)"
                            [attr.aria-label]="
                                child.firstName + ' ' + child.lastName
                            "
                            (click)="toggle(child)"
                        >
                            <mat-icon aria-hidden="true">{{
                                isGoing(child)
                                    ? 'check_box'
                                    : 'check_box_outline_blank'
                            }}</mat-icon>
                            <span>
                                <b
                                    >{{ child.firstName }}
                                    {{ child.lastName }}</b
                                >
                                {{ birthdayOf(child) }}
                            </span>
                        </button>
                        @if (child.isNew && removing() !== child.id) {
                            <button
                                mat-button
                                type="button"
                                [attr.aria-label]="'Remove ' + child.firstName"
                                (click)="removing.set(child.id)"
                            >
                                Remove
                            </button>
                        }
                        @if (removing() === child.id) {
                            <div class="notice" role="alert">
                                <p>
                                    Remove {{ child.firstName }} and everything
                                    you entered about them?
                                </p>
                                <button
                                    mat-button
                                    type="button"
                                    [disabled]="isWorking()"
                                    (click)="remove(child)"
                                >
                                    Yes, remove {{ child.firstName }}
                                </button>
                                <button
                                    mat-button
                                    type="button"
                                    (click)="removing.set(undefined)"
                                >
                                    Keep {{ child.firstName }}
                                </button>
                            </div>
                        }
                    </div>
                }
                @if (store.children().length > 0) {
                    <a mat-stroked-button routerLink="/enroll/who/add"
                        >Add another child</a
                    >
                }
                @if (asksWhoTakesWhat()) {
                    <h2>Who is in each class?</h2>
                    @for (class of enroll.pickedClasses(); track class.id) {
                        <fieldset>
                            <legend>{{ class.title }}</legend>
                            <div class="choices">
                                @for (child of store.going(); track child.id) {
                                    <button
                                        type="button"
                                        [attr.aria-pressed]="
                                            isTaking(child, class.id)
                                        "
                                        (click)="toggleTaking(child, class.id)"
                                    >
                                        {{ child.firstName }}
                                    </button>
                                }
                            </div>
                        </fieldset>
                    }
                }
                <div class="account">
                    <p>Signed in as {{ user()?.email }}.</p>
                    @if (isConnected()) {
                        <p role="status">
                            Google is connected. Use it to sign in next time.
                        </p>
                    } @else if (canConnectGoogle()) {
                        <button
                            mat-button
                            type="button"
                            [disabled]="isWorking()"
                            (click)="connectGoogle()"
                        >
                            <sol-google-logo />Connect Google
                        </button>
                    }
                    <button mat-button type="button" (click)="signOut()">
                        Not you? Sign out
                    </button>
                </div>
            </div>
            <div class="bar">
                @if (store.children().length > 0) {
                    <button mat-flat-button type="button" (click)="goOn()">
                        Continue
                    </button>
                } @else {
                    <a mat-flat-button routerLink="/enroll/who/add"
                        >Add a child</a
                    >
                }
            </div>
        }
    `,
    styleUrls: [
        '../details/details.css',
        '../details/fields.css',
        './who.component.css',
    ],
})
export class WhoComponent {
    protected readonly store = inject(FamilyStore);
    protected readonly enroll = inject(EnrollStore);
    private readonly signIn = inject(SignInService);
    private readonly router = inject(Router);

    protected readonly user = toSignal(inject(UserService).getUser());
    protected readonly isConnected = signal(false);
    protected readonly isWorking = signal(false);
    protected readonly problem = signal<string | undefined>(undefined);
    /** The child the parent is being asked about. */
    protected readonly removing = signal<string | undefined>(undefined);
    protected readonly canConnectGoogle = computed(
        () =>
            !this.user()?.providerData.some(
                ({ providerId }) => providerId === 'google.com'
            )
    );

    protected isGoing({ id }: FamilyChild): boolean {
        return this.store.going().some((child) => child.id === id);
    }

    protected birthdayOf({ details }: FamilyChild): string {
        return details.basics?.birthDate
            ? describeChild('about', { basics: details.basics })[0]
            : '';
    }

    protected async toggle(child: FamilyChild): Promise<void> {
        const ids = this.store.going().map(({ id }) => id);
        await this.attempt(() =>
            this.store.chooseGoing(
                ids.includes(child.id)
                    ? ids.filter((id) => id !== child.id)
                    : [...ids, child.id]
            )
        );
    }

    /** With one child, every class is theirs. */
    protected readonly asksWhoTakesWhat = computed(
        () =>
            this.store.going().length > 1 &&
            this.enroll.pickedClasses().length > 0
    );

    protected isTaking(child: FamilyChild, classId: string): boolean {
        return takersOf(
            classId,
            this.store.going(),
            this.store.taking()
        ).includes(child);
    }

    protected async toggleTaking(
        child: FamilyChild,
        classId: string
    ): Promise<void> {
        const taking = this.store.taking();
        const ids = taking[classId] ?? [];
        // Only classes still picked, so the list can't keep growing.
        const picked = this.enroll.pickedClasses().map(({ id }) => id);
        await this.attempt(() =>
            this.store.chooseTaking({
                ...Object.fromEntries(
                    Object.entries(taking).filter(([id]) => picked.includes(id))
                ),
                [classId]: ids.includes(child.id)
                    ? ids.filter((id) => id !== child.id)
                    : [...ids, child.id],
            })
        );
    }

    protected async remove({ id }: FamilyChild): Promise<void> {
        this.isWorking.set(true);
        await this.attempt(() => this.store.removeChild(id));
        this.isWorking.set(false);
        this.removing.set(undefined);
    }

    protected async goOn(): Promise<void> {
        if (this.store.going().length === 0) {
            this.problem.set('Choose at least one child to continue.');
            return;
        }
        const [unassigned] = this.asksWhoTakesWhat()
            ? findUnassigned(
                  this.enroll.pickedClasses(),
                  this.store.going(),
                  this.store.taking()
              )
            : [];
        if (unassigned) {
            this.problem.set(`${unassigned} to continue.`);
            return;
        }
        await this.router.navigate(['/enroll/details']);
    }

    private async attempt(change: () => Promise<void>): Promise<void> {
        this.problem.set(undefined);
        try {
            await change();
        } catch {
            this.problem.set(
                "We couldn't save that. Check your connection and try again."
            );
        }
    }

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
