import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { JUDGE_QUESTIONS } from '../content/judges';
import { canMakeVideo, makeVideo, totalSeconds } from '../movie';
import { isApplePhone } from '../state/install-hint';
import { Notices } from '../state/notices';
import { hasSound } from '../state/project';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { MinuteBarComponent } from './parts/minute-bar.component';
import { MoviePlayerComponent } from './parts/movie-player.component';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-finish',
    imports: [
        MinuteBarComponent,
        MoviePlayerComponent,
        RouterLink,
        StageBarComponent,
    ],
    styleUrl: 'finish.component.css',
    host: { '(window:beforeunload)': 'warn($event)' },
    template: `
        @if (progress() !== undefined) {
            <div class="making on-gold">
                <div class="scroll">
                    @if (leaving()) {
                        <h1 tabindex="-1">Stop making it?</h1>
                        <p>
                            <b
                                >Your clips are safe, but you’d have to start
                                this step again.</b
                            >
                        </p>
                    } @else {
                        <span class="percent" aria-hidden="true">{{
                            progress()
                        }}</span>
                        <h1 tabindex="-1">Making your video</h1>
                        <p>
                            <b
                                >Keep this open. It’s happening on your phone.
                                Nothing is uploaded.</b
                            >
                        </p>
                        <span class="unseen" role="status"
                            >{{ spokenProgress() }} percent</span
                        >
                    }
                </div>
                <div class="foot">
                    @if (leaving(); as answer) {
                        <button
                            type="button"
                            class="go is-dark"
                            (click)="answer(false)"
                        >
                            Keep going
                        </button>
                        <button
                            type="button"
                            class="alt"
                            (click)="answer(true)"
                        >
                            Stop
                        </button>
                    } @else {
                        <button type="button" class="alt" (click)="cancel()">
                            Cancel
                        </button>
                    }
                </div>
            </div>
        } @else {
            <sol-stage-bar
                [project]="project()"
                [current]="4"
                [back]="['/slingshot', project().id]"
            />
            <div class="scroll" [class.is-made]="made()">
                @if (made(); as made) {
                    <h1 tabindex="-1">You made it.</h1>
                    <video
                        controls
                        playsinline
                        aria-label="Your finished video"
                        preload="metadata"
                        [src]="made.url + '#t=0.1'"
                    ></video>
                    <p class="size">
                        <b
                            >{{ seconds() }} seconds, {{ megabytes() }} MB,
                            vertical.</b
                        >
                        That fits the rules.
                    </p>
                    @if (isApple) {
                        <p class="size">
                            Tap the button, then <b>Save Video</b>.
                        </p>
                    }
                } @else {
                    <h1 tabindex="-1">Watch it.</h1>
                    <sol-movie-player
                        [project]="project()"
                        (missingSound)="missingSound.set($event)"
                    />
                    <sol-minute-bar [project]="project()" />
                    @if (project().isMade && !isChanging()) {
                        <section class="panel">
                            <h2>You made this before</h2>
                            <p>
                                If you saved it to your phone, it’s with your
                                other videos. If not, make it again.
                            </p>
                        </section>
                    }
                    @for (scene of brokenScenes(); track scene.name) {
                        <section class="panel broken" role="alert">
                            <h2>“{{ scene.name }}” lost its sound</h2>
                            <p>
                                {{
                                    scene.isLive
                                        ? 'We can’t hear you in that clip. Film it again, or record your voice over it.'
                                        : 'We can’t open the voice you recorded. Record it again before you make your video.'
                                }}
                            </p>
                            <a class="pill" [routerLink]="scene.path">{{
                                scene.isLive ? 'Fix it' : 'Record it again'
                            }}</a>
                        </section>
                    }
                    @if (silentScenes(); as silent) {
                        <p class="line spread silent">
                            <span>{{ silent.words }}</span>
                            <a class="pill" [routerLink]="silent.path"
                                >Record</a
                            >
                        </p>
                    }
                    @if (!canFinish) {
                        <section class="panel">
                            <h2>This browser can’t make the video</h2>
                            <p>
                                Update your phone, then open this page again.
                                Your work is saved here.
                            </p>
                        </section>
                    }
                    <div class="name">
                        <label for="title"><b>Name your video</b></label>
                        <input
                            #title
                            id="title"
                            type="text"
                            maxlength="60"
                            autocomplete="off"
                            [value]="project().title"
                            (input)="rename(title.value)"
                        />
                    </div>
                    <div>
                        <label class="check">
                            <input
                                #captions
                                type="checkbox"
                                [checked]="project().captions"
                                (change)="showCaptions(captions.checked)"
                            />
                            <span>Show captions, made from your words</span>
                        </label>
                        <label class="check">
                            <input
                                #consent
                                type="checkbox"
                                [checked]="project().checks['consent']"
                                (change)="check('consent', consent.checked)"
                            />
                            <span
                                >Everyone in my video said yes to being in
                                it</span
                            >
                        </label>
                    </div>
                    <div>
                        <h2>What judges look for</h2>
                        @for (judge of judges; track judge.key) {
                            <label class="check">
                                <input
                                    #box
                                    type="checkbox"
                                    [checked]="project().checks[judge.key]"
                                    (change)="check(judge.key, box.checked)"
                                />
                                <span>{{ judge.question }}</span>
                            </label>
                        }
                    </div>
                }
            </div>
            <div class="foot">
                @if (made()) {
                    <button type="button" class="go" (click)="save()">
                        Save to my phone
                    </button>
                    <div class="line">
                        <button
                            type="button"
                            class="alt"
                            (click)="isChanging.set(true)"
                        >
                            Change something
                        </button>
                        <a
                            class="alt"
                            [routerLink]="['/slingshot', project().id, 'send']"
                            >Send it in</a
                        >
                    </div>
                } @else if (missing()) {
                    <a
                        class="go"
                        [routerLink]="['/slingshot', project().id, 'film']"
                        >{{
                            missing() === 1
                                ? 'Film the last scene'
                                : 'Film the last ' + missing() + ' scenes'
                        }}</a
                    >
                } @else {
                    <button
                        type="button"
                        class="go"
                        [disabled]="!canFinish"
                        (click)="make()"
                    >
                        {{
                            project().isMade ? 'Make it again' : 'Make my video'
                        }}
                    </button>
                }
            </div>
        }
    `,
})
export class FinishComponent {
    private readonly element: HTMLElement = inject(ElementRef).nativeElement;
    private readonly window = inject(DOCUMENT).defaultView;
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);
    private readonly consent =
        viewChild<ElementRef<HTMLInputElement>>('consent');

    protected readonly project = injectProject();
    protected readonly judges = JUDGE_QUESTIONS;
    protected readonly canFinish = canMakeVideo();
    protected readonly isApple =
        !!this.window && isApplePhone(this.window.navigator);

    /** Whole percent while making the video. */
    protected readonly progress = signal<number | undefined>(undefined);
    protected readonly spokenProgress = computed(
        () => Math.floor((this.progress() ?? 0) / 25) * 25
    );
    /** Set while someone who tried to leave hasn't said yes or no. */
    protected readonly leaving = signal<
        ((canLeave: boolean) => void) | undefined
    >(undefined);

    /** Back to the choices, though a finished video is still there. */
    protected readonly isChanging = signal(false);
    protected readonly made = computed(() => {
        const made = this.store.madeVideo();
        if (this.isChanging()) return undefined;
        return made?.projectId === this.project().id ? made : undefined;
    });
    protected readonly missing = computed(
        () => this.project().scenes.filter((scene) => !scene.clip).length
    );
    protected readonly seconds = computed(() => totalSeconds(this.project()));
    protected readonly megabytes = computed(() =>
        Math.max(1, Math.round((this.made()?.file.size ?? 0) / 1e6))
    );

    /** Names of scenes with a recording that can't be heard. */
    protected readonly missingSound = signal<string[]>([]);
    private readonly sceneLinks = computed(() => {
        const { id, scenes } = this.project();
        return scenes.map((scene, k) => ({
            name: scene.name,
            number: k + 1,
            isLive: scene.live,
            hasSound: hasSound(scene),
            path: ['/slingshot', id, scene.live ? 'film' : 'voice', `${k + 1}`],
        }));
    });
    protected readonly brokenScenes = computed(() =>
        this.sceneLinks().filter(
            (scene) =>
                scene.hasSound && this.missingSound().includes(scene.name)
        )
    );
    protected readonly silentScenes = computed(() => {
        const silent = this.sceneLinks().filter((scene) => !scene.hasSound);
        if (!silent.length) return undefined;
        const [{ name, number, path }] = silent;
        const last = silent.at(-1)?.number;
        const others = silent.slice(0, -1).map((scene) => scene.number);
        return {
            path,
            words:
                silent.length === 1
                    ? `Scene ${number}, “${name}”, has no voice.`
                    : `Scenes ${others.join(', ')} and ${last} have no voice.`,
        };
    });

    private making?: AbortController;

    constructor() {
        inject(DestroyRef).onDestroy(() => this.making?.abort());
        this.focusEachStep();
    }

    /** For the route: asks first while the video is being made. */
    canLeave(): boolean | Promise<boolean> {
        if (this.progress() === undefined) return true;
        this.leaving()?.(false);
        return new Promise((resolve) => {
            this.leaving.set((canLeave) => {
                this.leaving.set(undefined);
                resolve(canLeave);
            });
        });
    }

    protected warn(event: BeforeUnloadEvent): void {
        if (this.progress() !== undefined) event.preventDefault();
    }

    protected rename(title: string): void {
        this.store.rename(this.project().id, title);
    }

    protected check(key: string, isChecked: boolean): void {
        this.store.check(this.project().id, key, isChecked);
    }

    protected showCaptions(captions: boolean): void {
        this.store.showCaptions(this.project().id, captions);
    }

    protected async make(): Promise<void> {
        const project = this.project();
        if (!project.checks['consent']) {
            this.consent()?.nativeElement.focus();
            this.notices.show(
                'First, check the box that everyone in your video said yes.'
            );
            return;
        }
        const [broken] = this.brokenScenes();
        if (broken) {
            this.element.querySelector<HTMLElement>('.broken a')?.focus();
            this.notices.show(`First, fix the sound in “${broken.name}”.`);
            return;
        }
        this.notices.hide();
        const making = new AbortController();
        this.making = making;
        this.progress.set(0);
        try {
            const file = await makeVideo(
                project,
                (done) => this.progress.set(Math.round(done * 100)),
                making.signal
            );
            if (making.signal.aborted) return;
            this.store.keepMade(project.id, file);
            this.isChanging.set(false);
        } catch (error) {
            if (!making.signal.aborted) {
                this.notices.showError(
                    error,
                    'Something went wrong. Your work is safe. Try again.'
                );
            }
        } finally {
            this.progress.set(undefined);
            // Done while they were deciding, so there's nothing to lose.
            this.leaving()?.(true);
        }
    }

    /** The address stays the same, so the shell doesn't do it. */
    private focusEachStep(): void {
        const injector = inject(Injector);
        const step = computed(() => {
            if (this.leaving()) return 'leaving';
            if (this.progress() !== undefined) return 'making';
            return this.made() ? 'made' : 'choosing';
        });
        let last = step();
        effect(() => {
            if (step() === last) return;
            last = step();
            afterNextRender(
                () => {
                    this.element.querySelector('.scroll')?.scrollTo(0, 0);
                    this.element.querySelector('h1')?.focus();
                },
                { injector }
            );
        });
    }

    protected cancel(): void {
        this.making?.abort();
    }

    protected async save(): Promise<void> {
        const made = this.made();
        if (!made || !this.window) return;
        const { navigator, document } = this.window;
        const name = fileName(this.project().title);
        const file = new File([made.file], name, { type: made.file.type });
        // Only iPhones save to Photos this way. Android's list of apps has no
        // "save" in it, while a download there shows up in the gallery.
        if (this.isApple && navigator.canShare?.({ files: [file] })) {
            try {
                await navigator.share({ files: [file] });
                return;
            } catch (error) {
                if ((error as DOMException).name === 'AbortError') return;
            }
        }
        const link = document.createElement('a');
        link.href = made.url;
        link.download = name;
        link.click();
        this.notices.show('Saved. Look in your downloads or your gallery.');
    }
}

function fileName(title: string): string {
    const words = title.replace(/[^\p{L}\p{N} ]+/gu, '').trim();
    return `${words.replace(/ +/g, '-') || 'slingshot'}.mp4`;
}
