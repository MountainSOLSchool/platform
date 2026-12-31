import { Location } from '@angular/common';
import {
    Component,
    computed,
    inject,
    linkedSignal,
    resource,
    signal,
    untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import type { VideoClip } from '../model';
import {
    clipFit,
    type ClipSound,
    clipSoundOf,
    needsReview,
    nextToFilm,
} from '../state/project';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { ClipPartComponent } from './parts/clip-part.component';
import { ClipSoundComponent } from './parts/clip-sound.component';
import { injectFocus } from './parts/focus';
import { IconComponent } from './parts/icon.component';
import { MinuteBarComponent } from './parts/minute-bar.component';
import { MoviePlayerComponent } from './parts/movie-player.component';
import {
    SHOT_NAMES,
    ShotPictureComponent,
} from './parts/shot-picture.component';
import { SceneLengthComponent } from './parts/scene-length.component';
import { StageBarComponent } from './parts/stage-bar.component';
import { hasSoundTrack } from './parts/sound-track';
import { TakeChoiceComponent } from './parts/take-choice.component';

/** What a new clip still needs before it's finished. */
type Step = 'part' | 'sound';

const SOUND_WORDS: Record<ClipSound, string> = {
    talking: 'Talking in the clip',
    background: 'Its background sound',
    none: 'No sound from the clip',
};

@Component({
    selector: 'sol-slingshot-scene',
    imports: [
        ClipPartComponent,
        ClipSoundComponent,
        IconComponent,
        MinuteBarComponent,
        MoviePlayerComponent,
        RouterLink,
        SceneLengthComponent,
        ShotPictureComponent,
        StageBarComponent,
        TakeChoiceComponent,
    ],
    styleUrl: 'scene.component.css',
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="2"
            [back]="['/slingshot', project().id, 'film']"
        />
        @if (take(); as take) {
            <sol-take-choice
                [project]="project()"
                [index]="index()"
                [take]="take"
                (chosen)="startOver()"
            />
        } @else if (openStep() === 'part' && video(); as clip) {
            <sol-clip-part
                [project]="project()"
                [index]="index()"
                [clip]="clip"
                [isNew]="isNew()"
                (done)="finishPart(clip)"
                (another)="choose(true)"
            />
        } @else if (openStep() === 'sound' && video(); as clip) {
            @if (hasSound.value(); as sound) {
                <sol-clip-sound
                    [project]="project()"
                    [index]="index()"
                    [clip]="clip"
                    [hasSound]="sound === 'some'"
                    [hasPart]="hasPart(clip)"
                    [isNew]="isNew()"
                    (done)="finishSound()"
                    (part)="goTo('part')"
                    (another)="choose(true)"
                />
            } @else {
                <h1 class="opening">Opening your clip…</h1>
            }
        } @else {
            <div class="scroll">
                <div class="line spread beside">
                    <h1>
                        <small
                            >Scene {{ index() + 1 }} of
                            {{ project().scenes.length }}</small
                        >
                        {{ scene().name }}
                    </h1>
                    <sol-scene-length [project]="project()" [index]="index()" />
                </div>
                <sol-minute-bar [project]="project()" [current]="index()" />

                @if (isOpening()) {
                    <p class="opening" role="status">Opening your clip…</p>
                } @else if (scene().clip && !isChoosing()) {
                    <sol-movie-player
                        [class.with-choices]="video()"
                        [project]="project()"
                        [scene]="index()"
                    />
                    @if (video()) {
                        <div class="chosen">
                            <p>
                                <small>Part to use</small>
                                <b>{{ partWords() }}</b>
                            </p>
                            <button
                                type="button"
                                class="pill"
                                aria-label="Change the part to use"
                                (click)="goTo('part')"
                            >
                                Change
                            </button>
                        </div>
                        <div class="chosen">
                            <p>
                                <small>What people hear</small>
                                <b>{{ soundWords() }}</b>
                            </p>
                            <button
                                type="button"
                                class="pill"
                                aria-label="Change what people hear"
                                (click)="goTo('sound')"
                            >
                                Change
                            </button>
                        </div>
                    }
                } @else {
                    <div class="line how beside">
                        <sol-shot-picture [shot]="scene().shot" />
                        <div>
                            <small>Suggested shot</small>
                            <h2>{{ shotNames[scene().shot] }}</h2>
                            <p>{{ scene().hint }}</p>
                        </div>
                    </div>
                    @if (scene().say) {
                        <div class="panel">
                            <small>Your script for this scene</small>
                            <p>{{ scene().say }}</p>
                        </div>
                    }
                    <div class="choices">
                        <a class="first" routerLink="camera">
                            <sol-icon name="camera" />
                            <span>
                                <b>Film it now</b>
                                <span>Opens the camera with a timer</span>
                            </span>
                        </a>
                        <button type="button" (click)="file.click()">
                            <sol-icon name="picture" />
                            <span>
                                <b>Choose from my phone</b>
                                <span>A video or photo you already took</span>
                            </span>
                        </button>
                        <a routerLink="footage">
                            <sol-icon name="leaf" />
                            <span>
                                <b>Mountain SOL photos</b>
                                <span
                                    >Photos of Mountain SOL trails and
                                    classes</span
                                >
                            </span>
                        </a>
                        <a routerLink="clips">
                            <sol-icon name="play" />
                            <span>
                                <b>Free nature clips</b>
                                <span>For what you can’t film yourself</span>
                            </span>
                        </a>
                    </div>
                    <input
                        #file
                        hidden
                        type="file"
                        accept="video/*,image/*"
                        aria-label="A video or a photo from this phone"
                        (change)="open(file)"
                    />
                }
            </div>
            @if (scene().clip && !isOpening()) {
                <div class="foot">
                    @if (isChoosing()) {
                        <button
                            type="button"
                            class="alt"
                            (click)="choose(false)"
                        >
                            Keep the clip I have
                        </button>
                    } @else {
                        <a class="go" [routerLink]="next()">Use this clip</a>
                        <button
                            type="button"
                            class="alt"
                            (click)="choose(true)"
                        >
                            Choose a different clip
                        </button>
                    }
                </div>
            }
        }
    `,
})
export class SceneComponent {
    private readonly focus = injectFocus();
    private readonly location = inject(Location);
    private readonly recordings = inject(Recordings);
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly store = inject(SlingshotStore);

    protected readonly project = injectProject();
    protected readonly index = injectPosition('scene');
    // The address changes before a guard can answer for the new scene.
    protected readonly scene = computed(
        () => this.project().scenes[this.index()] ?? this.project().scenes[0]
    );
    protected readonly video = computed(() => {
        const { clip } = this.scene();
        return clip?.kind === 'video' ? clip : undefined;
    });
    private readonly clipKey = computed(() => this.video()?.key);
    /** The clip stays until another one takes its place. */
    protected readonly isChoosing = linkedSignal({
        source: this.index,
        computation: () => false,
    });
    protected readonly take = computed(() =>
        this.store.takeFor(this.scene().clip)
    );
    protected readonly isOpening = signal(false);
    protected readonly isNew = computed(() => needsReview(this.video()));

    /** In the address, so the phone's Back button goes back one step. */
    private readonly stepInAddress = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.get('step')))
    );
    /**
     * Stays while the clip and the address do. Otherwise making the scene as
     * long as its clip would end the step they are in.
     */
    private readonly step = linkedSignal<string, Step | undefined>({
        source: () =>
            [this.index(), this.clipKey(), this.stepInAddress()].join(),
        computation: () => {
            const wanted = this.stepInAddress();
            if (wanted === 'part' || wanted === 'sound') return wanted;
            return untracked(() => this.firstStepLeft());
        },
    });
    protected readonly openStep = computed(() =>
        this.isChoosing() || this.isOpening() ? undefined : this.step()
    );
    /** Undefined until that's known. */
    protected readonly hasSound = resource({
        params: () => this.clipKey(),
        loader: async (): Promise<'some' | 'none'> => {
            const clip = untracked(this.video);
            return clip && !(await hasSoundTrack(clip)) ? 'none' : 'some';
        },
    });

    protected readonly partWords = computed(() => {
        const clip = this.video();
        const { seconds } = this.scene();
        if (!clip) return '';
        if (clipFit(clip, seconds) !== 'longer') return 'The whole clip';
        const { start, duration } = clip;
        return `${start.toFixed(1)} to ${(start + seconds).toFixed(1)} of ${duration.toFixed(1)}s`;
    });
    protected readonly soundWords = computed(() =>
        this.hasSound.value() === 'none'
            ? 'This clip has no sound'
            : SOUND_WORDS[clipSoundOf(this.scene())]
    );
    protected readonly next = computed(() => {
        const project = this.project();
        const left = nextToFilm(project);
        const film = ['/slingshot', project.id, 'film'];
        return left < 0 ? film : [...film, `${left + 1}`];
    });

    protected readonly shotNames = SHOT_NAMES;
    /** The scene whose finished choices were opened from here to change one. */
    private changing?: number;

    protected choose(isChoosing: boolean): void {
        this.isChoosing.set(isChoosing);
        this.focus('h1');
    }

    protected hasPart(clip: VideoClip): boolean {
        return this.recordings.isPartChosen(clip);
    }

    protected goTo(step: Step): void {
        this.changing = this.isNew() ? undefined : this.index();
        void this.navigate(step);
    }

    protected async finishPart(clip: VideoClip): Promise<void> {
        if (!this.isNew()) {
            this.closeStep();
            return;
        }
        // Without it in the address, Back would open the first step left.
        await this.navigate('part', true);
        this.recordings.rememberPart(clip);
        await this.navigate('sound');
    }

    protected finishSound(): void {
        if (!this.isNew()) {
            this.closeStep();
            return;
        }
        this.store.finishReview(this.project().id, this.index());
        void this.router.navigate(this.next());
    }

    /** A new clip has its own steps, so an old one's address doesn't count. */
    protected startOver(): void {
        this.choose(false);
        if (this.stepInAddress()) void this.navigate(undefined, true);
    }

    protected async open(input: HTMLInputElement): Promise<void> {
        const file = input.files?.[0];
        if (!file) return;
        this.isOpening.set(true);
        const isKept = await this.recordings.keepClip(
            this.project(),
            this.index(),
            file
        );
        this.isOpening.set(false);
        input.value = '';
        if (isKept) this.startOver();
    }

    private firstStepLeft(): Step | undefined {
        const clip = this.video();
        if (!clip || !this.isNew()) return undefined;
        return clipFit(clip, this.scene().seconds) === 'same' ||
            this.recordings.isPartChosen(clip)
            ? 'sound'
            : 'part';
    }

    private closeStep(): void {
        // Back to the page it was opened from, or Back would open it again.
        if (this.changing === this.index()) this.location.back();
        else void this.navigate(undefined, true);
        this.changing = undefined;
    }

    private navigate(
        step: Step | undefined,
        replaceUrl = false
    ): Promise<boolean> {
        return this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { step },
            replaceUrl,
        });
    }
}
