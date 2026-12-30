import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { WINNERS } from '../content/ideas';
import type { Project } from '../model';
import { canMakeVideo, isStorageLasting } from '../movie';
import { ClipPictures } from '../state/clip-pictures';
import { InstallHint } from '../state/install-hint';
import { nextStage, STAGES } from '../state/project';
import { SlingshotStore } from '../state/slingshot-store';
import { injectFocus } from './parts/focus';
import { IconComponent } from './parts/icon.component';
import { LearningVideoComponent } from './parts/learning-video.component';
import { cssUrl } from './parts/minute-bar.component';

@Component({
    selector: 'sol-slingshot-home',
    imports: [IconComponent, LearningVideoComponent, RouterLink],
    styleUrl: 'home.component.css',
    template: `
        <div class="scroll">
            <section class="hero on-gold">
                <p class="who">Mountain SOL and the Slingshot Challenge</p>
                <h1>You have one minute.</h1>
                <p>
                    <b
                        >Pick something worth fixing. Film it on your phone.
                        We’ll help you put it together.</b
                    >
                </p>
                <div class="fan" aria-hidden="true">
                    <div class="log"></div>
                    <div class="autumn"></div>
                    <div class="creek"></div>
                </div>
            </section>

            @if (!canFinish) {
                <section class="panel">
                    <h2 class="small">You can plan here, but not finish</h2>
                    <p>
                        This browser can’t put a video together. Update your
                        phone, or open this page on a newer one before you film.
                    </p>
                </section>
            }
            @if (isPrivate()) {
                <section class="panel">
                    <h2 class="small">Nothing can be saved here</h2>
                    <p>
                        This looks like a private tab. Your work is gone when
                        you close it. Open this page in a normal tab first.
                    </p>
                </section>
            }

            <button type="button" class="go" (click)="start()">
                Start a video
            </button>
            <p class="due">
                @switch (store.daysLeft()) {
                    @case (undefined) {
                        This year’s challenge closed on February 5. You can
                        still make your video and show people.
                    }
                    @case (0) {
                        <b>Videos are due today.</b>
                    }
                    @case (1) {
                        <b>1 day left.</b> Videos are due February 5.
                    }
                    @default {
                        <b>{{ store.daysLeft() }} days left.</b> Videos are due
                        February 5.
                    }
                }
            </p>

            @if (install.way() !== 'none') {
                <section class="panel">
                    <div class="line spread">
                        <h2 class="small">Keep this on your phone</h2>
                        <button
                            type="button"
                            class="round"
                            aria-label="Hide this"
                            (click)="install.dismiss()"
                        >
                            <sol-icon name="close" />
                        </button>
                    </div>
                    @if (install.way() === 'iphone') {
                        <p>
                            Tap <b>Share</b>, then <b>Add to Home Screen</b>. It
                            works without a signal there.
                        </p>
                        <p>
                            Do this before you start. Videos you begin in the
                            browser stay in the browser, and your iPhone can
                            clear them if you don’t visit for a week.
                        </p>
                    } @else {
                        <p>
                            It gets its own icon and works without a signal.
                            Browsers can clear a page’s videos when a phone runs
                            low on space, and that’s less likely for an app.
                        </p>
                        <button
                            type="button"
                            class="pill"
                            (click)="install.install()"
                        >
                            <sol-icon name="phone" /> Add it
                        </button>
                    }
                </section>
            }

            @if (videos().length) {
                <h2 class="videos">Your videos</h2>
                @for (video of videos(); track video.id) {
                    @if (deleting() === video.id) {
                        <section class="panel">
                            <h3>Delete “{{ video.title }}”?</h3>
                            <p>
                                Its clips and voice are deleted too. You can’t
                                get them back.
                            </p>
                            <div class="line">
                                <button
                                    type="button"
                                    class="pill keep"
                                    (click)="keep()"
                                >
                                    Keep it
                                </button>
                                <button
                                    type="button"
                                    class="pill delete"
                                    (click)="delete(video.id)"
                                >
                                    Delete it
                                </button>
                            </div>
                        </section>
                    } @else {
                        <div class="video">
                            <a [routerLink]="[video.id]">
                                <i [style.background-image]="video.picture"></i>
                                <span>
                                    <b>{{ video.title }}</b>
                                    <small>{{ video.status }}</small>
                                </span>
                            </a>
                            <button
                                type="button"
                                class="trash"
                                [attr.aria-label]="'Delete ' + video.title"
                                (click)="ask(video.id)"
                            >
                                <sol-icon name="trash" />
                            </button>
                        </div>
                    }
                }
            }

            <h2>See who won</h2>
            <div class="slide winners">
                @for (winner of winners; track winner.youtubeId) {
                    <sol-learning-video [video]="winner" />
                }
            </div>
        </div>
    `,
})
export class HomeComponent {
    private readonly router = inject(Router);
    private readonly focus = injectFocus();
    private readonly pictures = inject(ClipPictures);
    protected readonly store = inject(SlingshotStore);
    protected readonly install = inject(InstallHint);

    protected readonly winners = WINNERS;
    protected readonly canFinish = canMakeVideo();
    protected readonly isPrivate = signal(false);
    /** The project whose row is asking for a yes. */
    protected readonly deleting = signal('');
    protected readonly videos = computed(() =>
        this.store.projects().map((project) => ({
            id: project.id,
            title: project.title || 'New video',
            status: statusOf(project),
            picture: cssUrl(
                this.pictures.of(project.scenes.find((s) => s.clip)?.clip)
            ),
        }))
    );

    constructor() {
        void isStorageLasting().then((isLasting) =>
            this.isPrivate.set(!isLasting)
        );
    }

    protected async start(): Promise<void> {
        // Loading comes after the first paint, and must not undo a new video.
        await this.store.ready;
        const { id } = this.store.start();
        await this.router.navigate(['/slingshot', id, 'ideas']);
    }

    protected ask(id: string): void {
        this.deleting.set(id);
        this.focus('.keep');
    }

    protected keep(): void {
        this.deleting.set('');
        this.focus('.videos');
    }

    protected delete(id: string): void {
        this.keep();
        this.store.remove(id);
    }
}

function statusOf(project: Project): string {
    const status = project.isMade
        ? 'Made'
        : `Next: ${STAGES[nextStage(project)].toLowerCase()}`;
    return project.isExample ? `Example. ${status}` : status;
}
