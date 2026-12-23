import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatTabsModule } from '@angular/material/tabs';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';

const PAGES = [
    { path: 'enrollments', label: 'Enrollments' },
    { path: 'students', label: 'Students' },
    { path: 'manage', label: 'Account' },
];

/** What every account page has around it. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-account-shell',
    imports: [MatTabsModule, RouterLink, RouterLinkActive, RouterOutlet],
    template: `
        <nav
            mat-tab-nav-bar
            disablePagination
            aria-label="Account"
            [tabPanel]="panel"
        >
            @for (page of pages; track page.path) {
                <a
                    #active="routerLinkActive"
                    mat-tab-link
                    routerLinkActive
                    [routerLink]="page.path"
                    [active]="active.isActive"
                    >{{ page.label }}</a
                >
            }
        </nav>
        <mat-tab-nav-panel #panel>
            <router-outlet />
        </mat-tab-nav-panel>
    `,
    styles: `
        :host {
            --mat-button-filled-container-height: 48px;
            --mat-button-filled-container-shape: 14px;
            --mat-button-filled-label-text-size: 16px;
            --mat-button-filled-label-text-weight: 700;
            --mat-button-filled-container-color: var(--sol-primary);
            --mat-button-outlined-container-height: 48px;
            --mat-button-outlined-container-shape: 14px;
            --mat-button-outlined-label-text-size: 16px;
            --mat-button-outlined-label-text-weight: 700;
            --mat-button-outlined-label-text-color: var(--sol-primary);
            --mat-button-outlined-outline-color: var(--sol-primary);
            --mat-button-text-container-height: 44px;
            --mat-button-text-label-text-size: 16px;
            --mat-button-text-label-text-weight: 700;
            --mat-button-text-label-text-color: var(--sol-primary);
            --mat-tab-label-text-size: 16px;
            --mat-tab-active-label-text-color: var(--sol-primary);
            --mat-tab-active-indicator-color: var(--sol-primary);
            display: block;
            max-width: 760px;
            margin: 0 auto;
            font-size: 16px;
        }
        [mat-tab-link] {
            min-width: 0;
            padding: 0 12px;
        }
        mat-tab-nav-panel {
            display: block;
            padding: 24px 0;
        }
    `,
})
export class AccountShellComponent {
    protected readonly pages = PAGES;
}
