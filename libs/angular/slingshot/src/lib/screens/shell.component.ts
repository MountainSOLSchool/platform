import {
    afterNextRender,
    Component,
    DestroyRef,
    DOCUMENT,
    type ElementRef,
    inject,
    Injector,
    viewChild,
    ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { registerSlingshotOffline } from '../offline/register';
import { InstallHint } from '../state/install-hint';
import { Notices } from '../state/notices';
import { SlingshotStore } from '../state/slingshot-store';

/** Fills the screen with its own look, and puts the portal back when it goes. */
@Component({
    selector: 'sol-slingshot-shell',
    imports: [RouterOutlet],
    encapsulation: ViewEncapsulation.None,
    styleUrls: [
        'styles/font.css',
        'styles/base.css',
        'styles/parts.css',
        'styles/forms.css',
    ],
    template: `
        <main class="sling" lang="en">
            <div #phone class="phone">
                @if (store.saveProblem(); as problem) {
                    <p class="banner" role="alert">{{ problem }}</p>
                } @else if (install.mayClear()) {
                    <div class="banner" role="status">
                        <p>
                            @if (install.isApple) {
                                Your iPhone can clear this page’s videos if you
                                don’t visit for a week. Finish soon, and save
                                your video to your phone.
                            } @else {
                                Your browser can clear this page’s videos when
                                your phone runs low on space. Finish soon, and
                                save your video to your phone.
                            }
                        </p>
                        <button type="button" (click)="install.hideWarning()">
                            OK
                        </button>
                    </div>
                }
                <router-outlet />
                <div class="toast" role="status">{{ notices.text() }}</div>
            </div>
        </main>
    `,
})
export class ShellComponent {
    // Its event comes once, so listen before the page can be installed.
    protected readonly install = inject(InstallHint);
    protected readonly store = inject(SlingshotStore);
    protected readonly notices = inject(Notices);
    private readonly phone =
        viewChild.required<ElementRef<HTMLElement>>('phone');

    constructor() {
        registerSlingshotOffline();
        this.dressPage();
        this.focusEachScreen();
    }

    private dressPage(): void {
        const document = inject(DOCUMENT);
        const { title, documentElement } = document;
        documentElement.classList.add('slingshot-open');
        const viewport = document.querySelector('meta[name="viewport"]');
        const size = viewport?.getAttribute('content') ?? '';
        // Lets the black reach under the notch.
        viewport?.setAttribute('content', `${size}, viewport-fit=cover`);

        inject(DestroyRef).onDestroy(() => {
            documentElement.classList.remove('slingshot-open');
            viewport?.setAttribute('content', size);
            document.title = title;
        });
    }

    /** So screen readers start at the top of the new screen, not nowhere. */
    private focusEachScreen(): void {
        const injector = inject(Injector);
        inject(Router)
            .events.pipe(
                filter((event) => event instanceof NavigationEnd),
                takeUntilDestroyed()
            )
            .subscribe(({ id }) => {
                this.notices.hideOld();
                afterNextRender(
                    () => {
                        const phone = this.phone().nativeElement;
                        phone.querySelector('.scroll')?.scrollTo(0, 0);
                        const heading = phone.querySelector('h1');
                        if (id === 1 || !heading) return;
                        heading.tabIndex = -1;
                        heading.focus({ preventScroll: true });
                    },
                    { injector }
                );
            });
    }
}
