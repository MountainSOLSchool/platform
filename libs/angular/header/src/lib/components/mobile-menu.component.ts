import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    inject,
    input,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterModule } from '@angular/router';
import { UserService } from '@sol/auth/user';

import { FirebaseAuthService } from '@sol/angular/auth/firebase';
import { map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { MatDividerModule } from '@angular/material/divider';
import { ProgramTabsComponent } from './program-tabs.component';

@Component({
    selector: 'sol-mobile-menu',
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        RouterModule,
        MatButtonModule,
        MatIconModule,
        MatMenuModule,
        MatDividerModule,
        ProgramTabsComponent,
        FirebaseAuthService,
    ],
    styles: [
        `
            :host {
                display: contents;
            }
        `,
    ],
    template: ` <button
            mat-icon-button
            [matMenuTriggerFor]="mobileMenu"
            aria-label="Account menu"
            style="color: #fff;"
        >
            <mat-icon>person</mat-icon>
        </button>

        <mat-menu #mobileMenu="matMenu">
            @if (showProgramTabs()) {
                <!-- eslint-disable-next-line @angular-eslint/template/click-events-have-key-events, @angular-eslint/template/interactive-supports-focus -- not a control: mat-menu closes on any click inside its panel, so this wrapper stops clicks on the program tabs from closing it -->
                <div (click)="$event.stopPropagation()">
                    <sol-program-tabs variant="menu" />
                </div>
                <mat-divider></mat-divider>
            }
            @if (email()) {
                <div class="menu-heading">{{ email() }}</div>
                <a mat-menu-item routerLink="/account/enrollments"
                    ><mat-icon>how_to_reg</mat-icon><span>Enrollments</span></a
                >
                <a mat-menu-item routerLink="/account/students"
                    ><mat-icon>people</mat-icon><span>Students</span></a
                >
                <a mat-menu-item routerLink="/account/manage"
                    ><mat-icon>manage_accounts</mat-icon
                    ><span>Manage Account</span></a
                >
                @if (showAdmin() && isAdmin()) {
                    <a mat-menu-item routerLink="/admin"
                        ><mat-icon>dashboard</mat-icon
                        ><span>Admin Dashboard</span></a
                    >
                }
                <mat-divider></mat-divider>
                <button mat-menu-item (click)="signOut()">
                    <mat-icon>logout</mat-icon>
                    <span>Sign Out</span>
                </button>
            } @else {
                <a mat-menu-item routerLink="/user/create">
                    <mat-icon>login</mat-icon>
                    <span>Register / Sign In</span>
                </a>
            }
        </mat-menu>`,
})
export class MobileMenuComponent {
    private readonly userService = inject(UserService);
    private readonly auth = inject(FirebaseAuthService);

    readonly showProgramTabs = input(false, { transform: booleanAttribute });
    /** For pages without the admin drawer next to this menu. */
    readonly showAdmin = input(false, { transform: booleanAttribute });

    readonly isAdmin = toSignal(this.userService.isAdmin(), {
        initialValue: false,
    });

    readonly email = toSignal(
        this.userService.getUser().pipe(map((u) => u?.email ?? null)),
        { initialValue: null as string | null }
    );

    signOut() {
        this.auth.logout();
    }
}
