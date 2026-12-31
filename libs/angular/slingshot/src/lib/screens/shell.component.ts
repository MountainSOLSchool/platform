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
import { StorageWarning } from '../state/storage-warning';
import { Notices } from '../state/notices';
import { SlingshotStore } from '../state/slingshot-store';

/** Fills the screen with its own look, and puts the portal back when it goes. */
@Component({
    selector: 'sol-slingshot-shell',
    imports: [RouterOutlet],
    encapsulation: ViewEncapsulation.None,
    styleUrls: [
        'styles/font.css',
        'styles/caption-fonts.css',
        'styles/caption-fonts-ext.css',
        'styles/base.css',
        'styles/parts.css',
        'styles/forms.css',
    ],
    template: `
        <main class="sling" lang="en">
            <div #phone class="phone">
                @if (store.saveProblem(); as problem) {
                    <p class="banner" role="alert">{{ problem }}</p>
                } @else if (warning.isShown()) {
                    <div class="banner" role="status">
                        <p>
                            @if (warning.isApple) {
                                An iPhone can erase what you’ve made here if you
                                don’t open this page for a week. When your video
                                is finished, save it to your phone.
                            } @else {
                                What you’ve made here can be erased if your
                                phone runs low on space. When your video is
                                finished, save it to your phone.
                            }
                        </p>
                        <button type="button" (click)="warning.hide()">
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
    protected readonly warning = inject(StorageWarning);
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
        // Lets the blue reach under the notch.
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
