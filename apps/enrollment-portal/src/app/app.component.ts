import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
    NavigationEnd,
    NavigationError,
    Router,
    RouterModule,
} from '@angular/router';
import { filter, map, take } from 'rxjs';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [RouterModule],
    selector: 'sol-root',
    template: ` <div>
            @if (isStarting()) {
                <p class="starting" role="status">Loading…</p>
            }
            <router-outlet></router-outlet>
        </div>
        <footer style="padding: 10px; border-top: 1px solid gray">
            <p>
                &#169; Mountain SOL
                {{ year }} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;
                <a href="https://www.mountainsol.org/privacy-policy/"
                    >Privacy Policy</a
                >
                &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; If you need help, please
                contact us at
                <a href="mailto:info@mountainsol.org"
                    >info&#64;mountainsol.org</a
                >
            </p>
        </footer>`,
    styles: [
        `
            .starting {
                min-height: 80vh;
                padding: 24px 16px;
                font-size: 17px;
            }
            footer a {
                color: var(--sol-primary, #006633);
                text-decoration: none;
            }
            footer a:hover {
                text-decoration: underline;
            }
        `,
    ],
})
export class AppComponent {
    readonly year = new Date().getFullYear();

    /** Guards can wait on the server, and until then there's no page to show. */
    protected readonly isStarting = toSignal(
        inject(Router).events.pipe(
            filter(
                (event) =>
                    event instanceof NavigationEnd ||
                    event instanceof NavigationError
            ),
            take(1),
            map(() => false)
        ),
        { initialValue: true }
    );
}
