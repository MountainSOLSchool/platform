import {
    afterNextRender,
    afterRenderEffect,
    Component,
    DestroyRef,
    type ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import {
    CLIP_CREDIT,
    CLIP_GROUPS,
    type ClipGroup,
    clipUrl,
    type FreeClip,
} from '../content/clips';
import { ideaOf } from '../content/ideas';
import { Notices } from '../state/notices';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
import { ShownClips } from '../state/shown-clips';
import { IconComponent } from './parts/icon.component';
import { StageBarComponent } from './parts/stage-bar.component';

const TIMEOUT_MS = 60_000;

@Component({
    selector: 'sol-slingshot-clips',
    imports: [IconComponent, StageBarComponent],
    styleUrl: 'clips.component.css',
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="2"
            [back]="['/slingshot', project().id, 'film', index() + 1 + '']"
        />
        <div class="head">
            <h1 class="unseen">Free nature clips</h1>
            <div class="line">
                <input
                    #words
                    type="text"
                    inputmode="search"
                    enterkeyhint="search"
                    autocomplete="off"
                    aria-label="Search clips"
                    placeholder="Search, like creek or fire"
                    [value]="shown.search()"
                    (input)="find(words.value)"
                    (keydown.enter)="words.blur()"
                />
                <button
                    type="button"
                    class="pill"
                    [attr.aria-pressed]="shown.isGrid()"
                    (click)="toggleGrid()"
                >
                    <sol-icon name="grid" /> All
                </button>
            </div>
            <div class="slide" role="group" aria-label="Kinds of clips">
                <button
                    type="button"
                    class="pill"
                    [attr.aria-pressed]="!shown.group()"
                    (click)="filter(undefined)"
                >
                    Everything
                </button>
                @for (group of groups; track group.id) {
                    <button
                        type="button"
                        class="pill"
                        [attr.aria-pressed]="shown.group() === group.id"
                        (click)="filter(group.id)"
                    >
                        {{ group.name }}
                    </button>
                }
            </div>
            <p class="unseen" role="status">{{ shown.clips().length }} clips</p>
        </div>
        @if (!shown.clips().length) {
            <div class="scroll">
                <h2>No clip for that</h2>
                <p>
                    Try another word, like water, bird or snow. Or film it where
                    you live. National Geographic looks for that anyway.
                </p>
            </div>
        } @else if (shown.isGrid()) {
            <div class="scroll">
                <p>
                    Film your own community wherever you can. These are for the
                    rest.
                </p>
                <div class="grid">
                    @for (clip of shown.clips(); track clip.file) {
                        <button
                            type="button"
                            class="small"
                            (click)="open($index)"
                        >
                            <img
                                alt=""
                                loading="lazy"
                                decoding="async"
                                [src]="url(clip, 'jpg')"
                            />
                            <span>{{ clip.name }}</span>
                        </button>
                    }
                </div>
            </div>
        } @else {
            <ul #deck class="deck" tabindex="-1" (scroll)="follow()">
                @for (clip of shown.clips(); track clip.file) {
                    <li>
                        <img
                            alt=""
                            [attr.loading]="$index > 2 ? 'lazy' : 'eager'"
                            [src]="url(clip, 'jpg')"
                        />
                        @if (isNear($index)) {
                            <video
                                loop
                                muted
                                playsinline
                                preload="auto"
                                [muted]="true"
                                [src]="url(clip, 'mp4')"
                                [attr.aria-label]="clip.name"
                            ></video>
                        }
                        <div class="words">
                            @if (fits(clip)) {
                                <small>For your topic</small>
                            }
                            <h2>{{ clip.name }}</h2>
                            <p>
                                {{ clip.place }}, {{ seconds(clip) }} seconds.
                                <a
                                    target="_blank"
                                    rel="noopener"
                                    [href]="clip.source"
                                    >{{ credit }}</a
                                >
                            </p>
                            <button
                                type="button"
                                class="go"
                                [disabled]="opening()"
                                (click)="use(clip)"
                            >
                                {{
                                    opening() === clip
                                        ? 'Opening…'
                                        : 'Use this clip'
                                }}
                            </button>
                        </div>
                    </li>
                }
            </ul>
        }
    `,
})
export class ClipsComponent {
    private readonly router = inject(Router);
    private readonly recordings = inject(Recordings);
    private readonly notices = inject(Notices);
    private readonly injector = inject(Injector);
    private readonly deck = viewChild<ElementRef<HTMLElement>>('deck');
    protected readonly shown = inject(ShownClips);

    protected readonly project = injectProject();
    protected readonly index = injectPosition('scene');
    protected readonly groups = CLIP_GROUPS;
    protected readonly credit = CLIP_CREDIT;
    protected readonly url = clipUrl;
    protected readonly opening = signal<FreeClip | undefined>(undefined);
    private readonly leaving = new AbortController();

    constructor() {
        this.shown.ideaId.set(this.project().ideaId);
        this.returnToClip();
        afterRenderEffect(() => {
            this.shown.position();
            this.shown.clips();
            this.playShown();
        });
        inject(DestroyRef).onDestroy(() => this.leaving.abort());
    }

    protected fits({ topics }: FreeClip): boolean {
        const { ideaId } = this.project();
        return !!ideaOf(ideaId) && topics.includes(ideaId);
    }

    protected seconds({ seconds }: FreeClip): number {
        return Math.round(seconds);
    }

    /** Only these are loaded, so swiping doesn't use up someone's data. */
    protected isNear(index: number): boolean {
        const ahead = index - this.shown.position();
        return ahead === 0 || ahead === 1;
    }

    protected find(words: string): void {
        this.shown.search.set(words);
        this.returnToClip();
    }

    protected filter(group: ClipGroup | undefined): void {
        this.shown.group.set(group);
        this.returnToClip();
    }

    protected toggleGrid(): void {
        this.shown.isGrid.update((isGrid) => !isGrid);
        this.returnToClip();
    }

    protected open(index: number): void {
        this.shown.position.set(index);
        this.toggleGrid();
    }

    protected follow(): void {
        const deck = this.deck()?.nativeElement;
        // Leaving the screen can scroll it back to the top.
        if (!deck?.clientHeight) return;
        this.shown.position.set(
            Math.min(
                this.shown.clips().length - 1,
                Math.round(deck.scrollTop / stepOf(deck))
            )
        );
    }

    protected async use(clip: FreeClip): Promise<void> {
        this.opening.set(clip);
        const file = await this.fetch(clip);
        if (this.leaving.signal.aborted) return;
        if (!file) {
            this.opening.set(undefined);
            this.notices.show(
                'That clip couldn’t be reached. Try again when you have a better signal.'
            );
            return;
        }
        const project = this.project();
        const isKept = await this.recordings.useFreeClip(
            project,
            this.index(),
            file,
            CLIP_CREDIT
        );
        this.opening.set(undefined);
        if (!isKept) return;
        await this.router.navigate(
            ['/slingshot', project.id, 'film', this.index() + 1],
            // So Back doesn't open the clips again.
            { replaceUrl: true }
        );
    }

    private returnToClip(): void {
        afterNextRender(
            () => {
                const deck = this.deck()?.nativeElement;
                deck?.scrollTo({
                    top: this.shown.position() * stepOf(deck),
                    behavior: 'instant',
                });
            },
            { injector: this.injector }
        );
    }

    private playShown(): void {
        const cards = this.deck()?.nativeElement.children ?? [];
        Array.from(cards).forEach((card, k) => {
            const video = card.querySelector('video');
            if (k !== this.shown.position()) video?.pause();
            // In low power mode iPhones refuse, and the picture stays.
            else void video?.play()?.catch(() => undefined);
        });
    }

    private async fetch(clip: FreeClip): Promise<Blob | undefined> {
        // `AbortSignal.any` would be shorter, but iPhones before iOS 17.4 lack it.
        const waiting = new AbortController();
        const giveUp = () => waiting.abort();
        const timer = setTimeout(giveUp, TIMEOUT_MS);
        this.leaving.signal.addEventListener('abort', giveUp);
        try {
            const response = await fetch(clipUrl(clip, 'mp4'), {
                credentials: 'omit',
                referrerPolicy: 'no-referrer',
                signal: waiting.signal,
            });
            return response.ok ? await response.blob() : undefined;
        } catch {
            return undefined;
        } finally {
            clearTimeout(timer);
            this.leaving.signal.removeEventListener('abort', giveUp);
        }
    }
}

/** From the start of one clip to the start of the next. */
function stepOf(deck: HTMLElement): number {
    const [first, second] = Array.from(deck.children) as HTMLElement[];
    return second ? second.offsetTop - first.offsetTop : deck.clientHeight || 1;
}
