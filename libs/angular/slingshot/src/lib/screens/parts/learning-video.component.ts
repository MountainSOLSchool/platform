import {
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    inject,
    input,
    signal,
} from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import type { LearningVideo } from '../../model';
import { NowPlaying } from '../../state/now-playing';
import { injectFocus } from './focus';
import { IconComponent } from './icon.component';

const YOUTUBE_ID = /^[\w-]{11}$/;

/** A YouTube video in the page. YouTube hears nothing until play is pressed. */
@Component({
    selector: 'sol-learning-video',
    imports: [IconComponent],
    template: `
        @if (playerUrl(); as url) {
            @if (isPlaying()) {
                <iframe
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowfullscreen
                    referrerpolicy="strict-origin-when-cross-origin"
                    [title]="video().title"
                    [src]="url"
                ></iframe>
            } @else {
                <button
                    type="button"
                    [style.background-color]="color()"
                    (click)="play()"
                >
                    <span class="unseen">Play</span>
                    <b>{{ video().title }}</b>
                    <span class="about">
                        <span class="play"><sol-icon name="play" /></span>
                        <span
                            >{{ video().by }}<br />
                            <span aria-hidden="true">{{ length() }}</span>
                            <span class="unseen">{{ spokenLength() }}</span>
                        </span>
                    </span>
                </button>
            }
            <div class="below">
                <span role="status">
                    @if (isOffline()) {
                        You’re offline. Connect to watch this one.
                    }
                </span>
                <a
                    target="_blank"
                    rel="noopener"
                    [attr.aria-label]="
                        'Open “' + video().title + '” in YouTube'
                    "
                    [href]="watchUrl()"
                    >Open in YouTube</a
                >
            </div>
        }
    `,
    styles: `
        :host {
            display: block;
        }
        iframe,
        button {
            display: flex;
            width: 100%;
            aspect-ratio: 16 / 9;
            border: 0;
            border-radius: 24px;
        }
        button {
            flex-direction: column;
            justify-content: space-between;
            gap: 14px;
            padding: 18px;
            color: var(--ink);
        }
        b {
            font-size: 26px;
            font-weight: 900;
            letter-spacing: -0.035em;
            line-height: 1;
            text-wrap: balance;
        }
        .about {
            display: flex;
            align-items: center;
            gap: 12px;
            font-size: 15px;
            font-weight: 700;
            line-height: 1.25;
        }
        .play {
            display: grid;
            flex: none;
            place-items: center;
            width: 56px;
            height: 56px;
            border-radius: 50%;
            background: var(--ink);
            color: var(--gold);
            --icon-fill: currentColor;
            --icon-line: 0;
        }
        .below {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            font-size: 14px;
        }
        a {
            display: grid;
            align-items: center;
            min-height: 44px;
            margin-left: auto;
            color: var(--muted);
        }
    `,
})
export class LearningVideoComponent {
    private readonly focus = injectFocus();
    private readonly nowPlaying = inject(NowPlaying);
    private readonly sanitizer = inject(DomSanitizer);
    private readonly navigator = inject(DOCUMENT).defaultView?.navigator;

    readonly video = input.required<LearningVideo>();
    readonly color = input('var(--gold)');

    protected readonly isOffline = signal(false);
    protected readonly isPlaying = computed(
        () => this.nowPlaying.player() === this
    );
    protected readonly watchUrl = computed(
        () => `https://www.youtube.com/watch?v=${this.video().youtubeId}`
    );
    protected readonly playerUrl = computed(() => {
        const { youtubeId } = this.video();
        // Only a plain id may go into an address we vouch for.
        if (!YOUTUBE_ID.test(youtubeId)) return undefined;
        return this.sanitizer.bypassSecurityTrustResourceUrl(
            `https://www.youtube-nocookie.com/embed/${youtubeId}?autoplay=1&playsinline=1&rel=0&modestbranding=1`
        );
    });
    protected readonly length = computed(() => {
        const { seconds } = this.video();
        return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    });
    protected readonly spokenLength = computed(() => {
        const { seconds } = this.video();
        return `${Math.floor(seconds / 60)} minutes ${seconds % 60} seconds`;
    });

    constructor() {
        inject(DestroyRef).onDestroy(() => this.nowPlaying.stop(this));
    }

    protected play(): void {
        this.isOffline.set(this.navigator?.onLine === false);
        if (this.isOffline()) return;
        this.nowPlaying.player.set(this);
        this.focus('iframe');
    }
}
