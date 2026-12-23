import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    output,
} from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink, RouterLinkActive } from '@angular/router';

const ADMIN = [
    { path: '/admin/report', icon: 'school', label: 'Classes' },
    { path: '/admin/students', icon: 'people', label: 'Students' },
    { path: '/admin/enrollments', icon: 'how_to_reg', label: 'Enrollments' },
];
const MEDIC = [
    { path: '/medic/admin/classes', icon: 'school', label: 'Classes' },
    {
        path: '/medic/admin/enrollments',
        icon: 'how_to_reg',
        label: 'Enrollments',
    },
];

/** What staff open most on a phone, one tap away. The rest is in the menu. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-staff-bar',
    imports: [MatIcon, RouterLink, RouterLinkActive],
    template: `
        <nav aria-label="Staff">
            @for (page of pages(); track page.path) {
                <a
                    routerLinkActive="active"
                    ariaCurrentWhenActive="page"
                    [routerLink]="page.path"
                >
                    <mat-icon aria-hidden="true">{{ page.icon }}</mat-icon>
                    {{ page.label }}
                </a>
            }
            <button
                type="button"
                [attr.aria-expanded]="isMenuOpen()"
                (click)="menuTapped.emit()"
            >
                <mat-icon aria-hidden="true">menu</mat-icon>
                Menu
            </button>
        </nav>
    `,
    styles: `
        :host {
            position: sticky;
            z-index: 2;
            bottom: 0;
            display: block;
            border-top: 1px solid var(--sol-input-border, #d5dfd0);
            background: #fff;
        }
        nav {
            display: flex;
        }
        a,
        button {
            display: flex;
            flex: 1;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            min-width: 0;
            height: 60px;
            padding: 0;
            border: 0;
            background: none;
            color: #4b5a45;
            font: 700 13px var(--sol-font-body);
            text-decoration: none;
            cursor: pointer;
        }
        .active {
            background: #dcebd5;
            color: var(--sol-primary, #006633);
        }
        a:focus-visible,
        button:focus-visible {
            outline: 3px solid #f6c445;
            outline-offset: -3px;
        }
        @media print {
            :host {
                display: none;
            }
        }
    `,
})
export class StaffBarComponent {
    readonly isAdmin = input.required<boolean>();
    readonly isMenuOpen = input.required<boolean>();
    readonly menuTapped = output();

    protected readonly pages = computed(() => (this.isAdmin() ? ADMIN : MEDIC));
}
