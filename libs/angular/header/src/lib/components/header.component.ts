import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    inject,
    signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { UserService } from '@sol/auth/user';
import { BreakpointObserver } from '@angular/cdk/layout';
import { filter, map } from 'rxjs';
import { MatToolbarModule } from '@angular/material/toolbar';
import { MatSidenavModule } from '@angular/material/sidenav';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { ProgramTabsComponent } from './program-tabs.component';
import { UserMenuComponent } from './user-menu.component';
import { MobileMenuComponent } from './mobile-menu.component';
import { AdminDrawerNavComponent } from './admin-drawer-nav.component';
import { StaffBarComponent } from './staff-bar.component';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        RouterModule,
        MatToolbarModule,
        MatSidenavModule,
        MatButtonModule,
        MatIconModule,
        ProgramTabsComponent,
        UserMenuComponent,
        MobileMenuComponent,
        AdminDrawerNavComponent,
        StaffBarComponent,
    ],
    styles: [
        `
            :host {
                display: flex;
                flex-direction: column;
                min-height: 100vh;
            }
            .toolbar {
                background: var(--sol-header-bg, rgb(20, 51, 0));
                color: var(--sol-header-text, #fff);
                /* What Material colors the toolbar's text buttons with. */
                --mat-toolbar-container-text-color: #fff;
                padding: 0 12px;
            }
            .programs {
                justify-content: flex-end;
                padding: 0 14px;
                background: var(--sol-header-bg, rgb(20, 51, 0));
            }
            .toolbar-left {
                display: flex;
                align-items: center;
                flex: 1;
                min-width: 0;
            }
            .logo-group {
                display: flex;
                align-items: center;
                cursor: pointer;
                text-decoration: none;
                color: inherit;
            }
            .logo-group img {
                width: 40px;
                height: 40px;
                border-radius: 8px;
                margin-right: 10px;
            }
            .logo-group h2 {
                margin: 0;
                white-space: nowrap;
            }
            .toolbar-right {
                display: flex;
                align-items: center;
            }
            .split-btn {
                display: flex;
                align-items: center;
                border: 1px solid rgba(255, 255, 255, 0.3);
                border-radius: 24px;
                overflow: hidden;
            }
            .split-divider {
                width: 1px;
                height: 24px;
                background: rgba(255, 255, 255, 0.3);
            }
            .staff {
                --mat-button-text-label-text-size: 16px;
            }
            @media print {
                mat-sidenav,
                .side-nav {
                    display: none;
                }
                mat-sidenav-content {
                    margin: 0 !important;
                }
            }
            .body {
                display: flex;
                flex: 1;
            }
            mat-sidenav-container {
                flex: 1;
                min-width: 0;
                background: #fff;
            }
            mat-sidenav,
            .side-nav {
                width: 260px;
            }
            /* Stays in view while the page scrolls. 64px is the toolbar. */
            .side-nav {
                position: sticky;
                top: 0;
                flex: none;
                box-sizing: border-box;
                height: calc(100vh - 64px);
                border-right: 1px solid var(--sol-input-border);
                background: #fff;
            }
            @media (max-width: 620px) {
                .toolbar {
                    padding: 0 8px;
                }
                .logo-group h2 {
                    font-size: 1.1rem;
                }
            }
        `,
    ],
    template: `
        <header>
            <mat-toolbar class="toolbar">
                <div class="toolbar-left">
                    <a class="logo-group" routerLink="/">
                        <img src="assets/header/sol-logo.png" alt="" />
                        <h2>Mountain SOL</h2>
                    </a>
                    @if (isDesktop() && showProgramTabs()) {
                        <sol-program-tabs variant="toolbar" />
                    }
                </div>

                <div class="toolbar-right">
                    @if (isDesktop()) {
                        @if (isAdminUser() && !hasSideNav()) {
                            <div class="split-btn">
                                <button
                                    mat-icon-button
                                    (click)="toggleDrawer()"
                                    aria-label="Toggle admin menu"
                                    style="color: #fff;"
                                >
                                    <mat-icon>menu</mat-icon>
                                </button>
                                <div class="split-divider"></div>
                                <sol-user-menu />
                            </div>
                        } @else {
                            <sol-user-menu />
                        }
                    } @else {
                        @if (isAdminUser() && !hasStaffBar()) {
                            <a
                                mat-button
                                class="staff"
                                [routerLink]="
                                    isAdmin() ? '/admin' : '/medic/admin'
                                "
                                >Staff</a
                            >
                        }
                        <sol-mobile-menu />
                    }
                </div>
            </mat-toolbar>
            @if (!isDesktop() && showProgramTabs()) {
                <sol-program-tabs class="programs" variant="link" />
            }
        </header>

        <div class="body">
            @if (hasSideNav()) {
                <div class="side-nav">
                    <sol-admin-drawer-nav
                        [isAdmin]="isAdmin()"
                        [isMedicAdmin]="isMedicAdmin()"
                        [isFinance]="isFinance()"
                    />
                </div>
            }
            <mat-sidenav-container>
                @if (isAdminUser() && !hasSideNav()) {
                    <!-- Focusing the search box would bring up a phone's keyboard. -->
                    <mat-sidenav
                        position="end"
                        autoFocus="dialog"
                        [opened]="drawerOpen()"
                        fixedInViewport
                        [fixedBottomGap]="hasStaffBar() ? 61 : 0"
                        (openedChange)="drawerOpen.set($event)"
                    >
                        <sol-admin-drawer-nav
                            isOverlay
                            [isAdmin]="isAdmin()"
                            [isMedicAdmin]="isMedicAdmin()"
                            [isFinance]="isFinance()"
                        />
                    </mat-sidenav>
                }
                <mat-sidenav-content>
                    <div style="padding: 1rem">
                        <router-outlet></router-outlet>
                    </div>
                </mat-sidenav-content>
            </mat-sidenav-container>
        </div>
        @if (hasStaffBar()) {
            <sol-staff-bar
                [isAdmin]="isAdmin()"
                [isMenuOpen]="drawerOpen()"
                (menuTapped)="toggleDrawer()"
            />
        }
    `,
})
export class HeaderComponent {
    private readonly userService = inject(UserService);
    private readonly router = inject(Router);

    readonly isDesktop = toSignal(
        inject(BreakpointObserver)
            .observe('(min-width: 620px)')
            .pipe(map(({ matches }) => matches)),
        { initialValue: true }
    );

    private readonly url = toSignal(
        this.router.events.pipe(
            filter((e): e is NavigationEnd => e instanceof NavigationEnd),
            map(() => this.router.url)
        ),
        { initialValue: this.router.url }
    );

    readonly isAdmin = toSignal(this.userService.isAdmin(), {
        initialValue: false,
    });
    readonly isMedicAdmin = toSignal(this.userService.isMedicAdmin(), {
        initialValue: false,
    });

    readonly isFinance = toSignal(this.userService.isFinance(), {
        initialValue: false,
    });

    readonly isAdminUser = computed(
        () => this.isAdmin() || this.isMedicAdmin()
    );

    readonly drawerOpen = signal(false);

    private readonly isStaffPage = computed(() =>
        /^\/(admin|medic\/admin|calendar)(\/|$|\?)/.test(this.url())
    );
    private readonly isWide = toSignal(
        inject(BreakpointObserver)
            .observe('(min-width: 1100px)')
            .pipe(map(({ matches }) => matches)),
        { initialValue: false }
    );
    /** On a wide screen the menu stays open, so nobody has to look for it. */
    readonly hasSideNav = computed(
        () => this.isWide() && this.isStaffPage() && this.isAdminUser()
    );
    readonly hasStaffBar = computed(
        () => !this.isDesktop() && this.isStaffPage() && this.isAdminUser()
    );

    readonly showProgramTabs = computed(() => {
        const u = this.url();
        return (
            u.startsWith('/classes') ||
            u.startsWith('/medic/sign-up') ||
            u === '/'
        );
    });

    toggleDrawer() {
        this.drawerOpen.update((v) => !v);
    }

    constructor() {
        effect(() => {
            this.url();
            this.drawerOpen.set(false);
        });
    }
}
