import {
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { MAX_SECONDS } from '../model';
import { totalSeconds } from '../movie';
import { Notices } from '../state/notices';
import { MIN_SCENE_SECONDS, voiceWarning } from '../state/project';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { injectFocus } from './parts/focus';
import { IconComponent } from './parts/icon.component';
import { MinuteBarComponent } from './parts/minute-bar.component';
import { MoviePlayerComponent } from './parts/movie-player.component';
import {
    SHOT_NAMES,
    ShotPictureComponent,
} from './parts/shot-picture.component';
import { StageBarComponent } from './parts/stage-bar.component';
import { TakeChoiceComponent } from './parts/take-choice.component';
import { TrimStripComponent } from './parts/trim-strip.component';

@Component({
    selector: 'sol-slingshot-scene',
    imports: [
        IconComponent,
        MinuteBarComponent,
        MoviePlayerComponent,
        RouterLink,
        ShotPictureComponent,
        StageBarComponent,
        TakeChoiceComponent,
        TrimStripComponent,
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
                (chosen)="choose(false)"
            />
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
                    <div class="length" role="group" aria-label="Scene length">
                        <button
                            type="button"
                            class="round"
                            aria-label="One second shorter"
                            [disabled]="scene().seconds <= minSeconds"
                            (click)="changeLength(-1)"
                        >
                            <sol-icon name="minus" />
                        </button>
                        <b aria-live="polite"
                            >{{ scene().seconds
                            }}<span aria-hidden="true">s</span
                            ><span class="unseen"> seconds</span></b
                        >
                        <button
                            type="button"
                            class="round"
                            aria-label="One second longer"
                            (click)="changeLength(1)"
                        >
                            <sol-icon name="plus" />
                        </button>
                    </div>
                </div>
                <sol-minute-bar [project]="project()" [current]="index()" />

                @if (isOpening()) {
                    <p class="opening" role="status">Opening your clip…</p>
                } @else if (scene().clip && !isChoosing()) {
                    <sol-movie-player
                        #player
                        [project]="project()"
                        [scene]="index()"
                    />
                    @if (video(); as clip) {
                        @if (clip.duration > scene().seconds + 0.3) {
                            <div class="trim">
                                <p>
                                    Your clip is longer than this scene. Drag
                                    the box to choose which
                                    {{ scene().seconds }} seconds to use.
                                </p>
                                <sol-trim-strip
                                    [clip]="clip"
                                    [seconds]="scene().seconds"
                                    (moved)="player.showStart($event)"
                                    (chosen)="setStart($event)"
                                />
                            </div>
                        }
                        <label class="check">
                            <input
                                #live
                                type="checkbox"
                                [checked]="scene().live"
                                (change)="setLive(live.checked)"
                            />
                            <span
                                >I’m speaking in this clip, so use its
                                sound</span
                            >
                        </label>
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
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);
    private readonly recordings = inject(Recordings);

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
    /** The clip stays until another one takes its place. */
    protected readonly isChoosing = linkedSignal({
        source: this.index,
        computation: () => false,
    });
    protected readonly take = computed(() =>
        this.store.takeFor(this.scene().clip)
    );
    protected readonly isOpening = signal(false);
    protected readonly next = computed(() => {
        const { id, scenes } = this.project();
        const left = scenes.findIndex((scene) => !scene.clip);
        const film = ['/slingshot', id, 'film'];
        return left < 0 ? film : [...film, `${left + 1}`];
    });

    protected readonly shotNames = SHOT_NAMES;
    protected readonly minSeconds = MIN_SCENE_SECONDS;

    protected choose(isChoosing: boolean): void {
        this.isChoosing.set(isChoosing);
        this.focus('h1');
    }

    protected changeLength(by: number): void {
        if (by > 0 && totalSeconds(this.project()) >= MAX_SECONDS) {
            this.notices.show(
                'Your video is already a minute long, which is the limit. Make another scene shorter first.'
            );
            return;
        }
        this.store.setSeconds(
            this.project().id,
            this.index(),
            this.scene().seconds + by
        );
        const warning = by < 0 && voiceWarning(this.scene());
        if (warning) this.notices.show(warning);
    }

    protected setStart(start: number): void {
        this.store.setStart(this.project().id, this.index(), start);
    }

    protected setLive(isLive: boolean): void {
        this.store.setLive(this.project().id, this.index(), isLive);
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
        if (isKept) this.choose(false);
    }
}
