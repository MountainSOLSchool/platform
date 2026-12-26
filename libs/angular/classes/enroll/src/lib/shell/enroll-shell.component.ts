import { Location } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import {
    ActivatedRoute,
    NavigationEnd,
    Router,
    RouterLink,
    RouterOutlet,
} from '@angular/router';
import { NewEnrollmentAccess, STAY_ON_OLDER_ENROLLMENT } from '@sol/auth/user';
import { MobileMenuComponent, ProgramTabsComponent } from '@sol/header';
import { filter, map, startWith } from 'rxjs';
import { EnrollStore } from '../enroll.store';

const STEPS = [
    { id: 'classes', label: 'Classes' },
    { id: 'who', label: "Who's going" },
    { id: 'details', label: 'Details' },
    { id: 'permissions', label: 'Permissions' },
    { id: 'pay', label: 'Pay' },
];

const ADDING = ['classes', 'pay'];

/** The page around every step: brand, progress and a way back. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-enroll-shell',
    imports: [
        MatIconButton,
        MatIcon,
        MobileMenuComponent,
        ProgramTabsComponent,
        RouterLink,
        RouterOutlet,
    ],
    template: `
        <header>
            <div class="brand">
                @if (stepIndex() > 0) {
                    <button
                        mat-icon-button
                        type="button"
                        aria-label="Back"
                        (click)="back()"
                    >
                        <mat-icon>arrow_back</mat-icon>
                    </button>
                }
                <a routerLink="/enroll/classes">
                    <img src="assets/header/sol-logo.png" alt="" />
                    Mountain SOL
                </a>
                <sol-mobile-menu
                    showAdmin
                    [showProgramTabs]="!isChoosingProgram()"
                />
            </div>
            <div class="progress" aria-hidden="true">
                @for (step of steps(); track step.id) {
                    <span [class.reached]="$index <= stepIndex()"></span>
                }
            </div>
            <div class="step">
                <p>
                    Step {{ stepIndex() + 1 }} of {{ steps().length }}:
                    {{ steps()[stepIndex()].label }}
                </p>
                @if (isChoosingProgram()) {
                    <sol-program-tabs variant="link" />
                }
            </div>
        </header>
        <main>
            <router-outlet />
        </main>
    `,
    styleUrl: './enroll-shell.component.css',
})
export class EnrollShellComponent {
    private readonly location = inject(Location);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);

    private readonly enroll = inject(EnrollStore);

    private readonly step = toSignal(
        this.router.events.pipe(
            filter((event) => event instanceof NavigationEnd),
            startWith(undefined),
            map(() => this.route.snapshot.firstChild?.data['step'])
        )
    );
    /** Adding a class is two steps, unless something else needs doing. */
    protected readonly steps = computed(() => {
        const short = STEPS.filter(({ id }) => ADDING.includes(id));
        return this.enroll.isAdding() &&
            short.some(({ id }) => id === this.step())
            ? short
            : STEPS;
    });
    protected readonly stepIndex = computed(() =>
        Math.max(
            0,
            this.steps().findIndex(({ id }) => id === this.step())
        )
    );

    /** Where someone may still be after medic classes instead. */
    protected readonly isChoosingProgram = computed(
        () => this.stepIndex() === 0 && !this.enroll.isAdding()
    );

    constructor() {
        inject(NewEnrollmentAccess)
            .turnsOutClosed()
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                // Signing in works either way, and the next page knows.
                if (this.route.snapshot.firstChild?.data['isAlwaysOpen'])
                    return;
                this.router.navigateByUrl('/classes/enrollment', {
                    info: STAY_ON_OLDER_ENROLLMENT,
                });
            });
    }

    protected back(): void {
        // An emailed link opens a new tab, which has nowhere to go back to.
        if (history.length > 1) {
            this.location.back();
        } else {
            this.router.navigate(['/enroll/classes']);
        }
    }
}
