import {
    Component,
    computed,
    DestroyRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { openMicrophone, record, type Recording } from '../movie';
import { Notices } from '../state/notices';
import { secondsToSay } from '../state/project';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { injectFocus } from './parts/focus';
import { IconComponent } from './parts/icon.component';
import { MinuteBarComponent } from './parts/minute-bar.component';
import { MoviePlayerComponent } from './parts/movie-player.component';
import { StageBarComponent } from './parts/stage-bar.component';
import { TakeChoiceComponent } from './parts/take-choice.component';

const COUNT_FROM = 3;
const COUNT_STEP_MS = 700;

type VoiceState =
    | { status: 'idle' }
    | { status: 'counting'; count: number }
    | { status: 'recording'; time: number }
    | { status: 'saving' };

@Component({
    selector: 'sol-slingshot-voice',
    imports: [
        IconComponent,
        MinuteBarComponent,
        MoviePlayerComponent,
        RouterLink,
        StageBarComponent,
        TakeChoiceComponent,
    ],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="3"
            [back]="['/slingshot', project().id]"
        />
        @if (take(); as take) {
            <sol-take-choice
                [project]="project()"
                [index]="index()"
                [take]="take"
                (chosen)="focus('h1')"
            />
        } @else {
            <div class="scroll">
                @if (state().status === 'idle') {
                    <sol-minute-bar
                        area="voice"
                        [project]="project()"
                        [current]="index()"
                    />
                }
                <div class="line about beside">
                    <sol-movie-player
                        [project]="project()"
                        [scene]="index()"
                        [isSilent]="state().status !== 'idle'"
                        [hasButton]="false"
                    />
                    <div>
                        <h1>
                            <small
                                >Record your voice for scene
                                {{ index() + 1 }}</small
                            >
                            {{ scene().name }}
                        </h1>
                        @if (state().status === 'idle') {
                            <p class="fit" [class.is-over]="isOver()">
                                {{ fit() }}
                            </p>
                        } @else {
                            <span class="clock" aria-hidden="true">{{
                                clock()
                            }}</span>
                        }
                    </div>
                </div>
                <textarea
                    #words
                    [class.is-long]="scene().say.length > 90"
                    aria-label="Your script for this scene"
                    placeholder="Write what you want to say in this scene"
                    [readOnly]="state().status !== 'idle'"
                    [value]="scene().say"
                    (input)="write(words.value)"
                ></textarea>
                @if (scene().live) {
                    <p class="panel">
                        @if (scene().voice) {
                            People hear you talking in the clip in this scene.
                            Your voice recording is still saved, but it isn’t
                            heard.
                        } @else {
                            You are already speaking in this scene, so you don’t
                            need to record it again.
                        }
                        The words above become the captions.
                    </p>
                }
            </div>
            <div class="foot">
                <span class="unseen" role="status">{{ spoken() }}</span>
                @if (state().status !== 'idle') {
                    <div class="bar" aria-hidden="true">
                        <i [style.width.%]="progress()"></i>
                    </div>
                    <button
                        type="button"
                        class="go"
                        [disabled]="state().status !== 'recording'"
                        (click)="stop()"
                    >
                        Stop
                    </button>
                } @else if (scene().live) {
                    <a class="go" [routerLink]="next()">{{ nextLabel() }}</a>
                    <button type="button" class="alt" (click)="talkOver()">
                        {{
                            scene().voice
                                ? 'Use my voice recording instead'
                                : 'Record my voice instead'
                        }}
                    </button>
                } @else if (scene().voice) {
                    <a class="go" [routerLink]="next()">{{ nextLabel() }}</a>
                    <div class="line">
                        <button type="button" class="alt" (click)="listen()">
                            Listen
                        </button>
                        <button type="button" class="alt" (click)="talk()">
                            Record again
                        </button>
                    </div>
                } @else {
                    <button
                        type="button"
                        class="go"
                        [disabled]="!scene().say.trim()"
                        (click)="talk()"
                    >
                        <sol-icon name="microphone" /> Record
                    </button>
                    <div class="line">
                        <button
                            type="button"
                            class="alt"
                            (click)="file.click()"
                        >
                            Choose a recording
                        </button>
                        <a class="alt" [routerLink]="next()">{{
                            isLast() ? 'Skip' : 'Skip this scene'
                        }}</a>
                    </div>
                }
                <input
                    #file
                    hidden
                    type="file"
                    accept="audio/*,video/*"
                    aria-label="A recording from this phone"
                    (change)="open(file)"
                />
            </div>
        }
    `,
    styles: `
        .about {
            --player-height: 170px;
            gap: 16px;
        }
        @media (max-height: 620px) {
            .about {
                --player-height: 130px;
            }
        }
        sol-movie-player {
            flex: none;
            margin: 0;
            border-radius: 20px;
        }
        h1 {
            --size: 27px;
        }
        h1 small {
            display: block;
            margin-bottom: 6px;
            font-weight: 700;
            letter-spacing: 0;
            line-height: 1.2;
        }
        .fit {
            margin-top: 8px;
            color: var(--muted);
            font-size: 15px;
            font-weight: 700;
        }
        .is-over {
            color: var(--bad);
        }
        textarea {
            flex: 1 0 auto;
            min-height: 150px;
            field-sizing: content;
            font-size: 23px;
            font-weight: 800;
            letter-spacing: -0.025em;
            line-height: 1.15;
        }
        .is-long {
            font-size: 20px;
        }
        .panel {
            display: block;
        }
        .clock {
            display: block;
            margin-top: 12px;
            font-size: 64px;
            font-weight: 900;
            letter-spacing: -0.05em;
            line-height: 1;
        }
        .bar {
            overflow: hidden;
            height: 8px;
            border-radius: 9px;
            background: var(--panel-2);
        }
        i {
            display: block;
            height: 100%;
            background: var(--blue);
        }
    `,
})
export class VoiceComponent {
    protected readonly focus = injectFocus();
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);
    private readonly recordings = inject(Recordings);
    private readonly player = viewChild(MoviePlayerComponent);

    protected readonly project = injectProject();
    protected readonly index = injectPosition('scene');
    protected readonly scene = computed(
        () => this.project().scenes[this.index()] ?? this.project().scenes[0]
    );
    protected readonly take = computed(() =>
        this.store.takeFor(this.scene().voice)
    );
    protected readonly isLast = computed(
        () => this.index() === this.project().scenes.length - 1
    );
    protected readonly next = computed(() => [
        '/slingshot',
        this.project().id,
        ...(this.isLast() ? ['finish'] : ['voice', `${this.index() + 2}`]),
    ]);
    protected readonly nextLabel = computed(() =>
        this.isLast() ? 'Next: finish my video' : 'Next scene'
    );

    private readonly secondsNeeded = computed(() =>
        secondsToSay(this.scene().say)
    );
    protected readonly isOver = computed(
        () => this.secondsNeeded() > this.scene().seconds
    );
    protected readonly fit = computed(() => {
        const { seconds } = this.scene();
        const needed = this.secondsNeeded();
        if (!needed) return `This scene is ${seconds} seconds long.`;
        return this.isOver()
            ? `This takes about ${needed} seconds to read, but the scene is ${seconds} seconds long. Shorten it a little.`
            : `This takes about ${needed} seconds to read. The scene is ${seconds} seconds long.`;
    });

    protected readonly state = signal<VoiceState>({ status: 'idle' });
    protected readonly clock = computed(() => {
        const state = this.state();
        if (state.status === 'counting') return state.count;
        if (state.status === 'recording') {
            return Math.ceil(this.scene().seconds - state.time);
        }
        return 'Saving';
    });
    protected readonly progress = computed(() => {
        const state = this.state();
        return state.status === 'recording'
            ? (state.time / this.scene().seconds) * 100
            : 0;
    });
    /** Kept short, or the microphone would record the screen reader. */
    protected readonly spoken = computed(() => {
        const state = this.state();
        if (state.status === 'counting') return 'Get ready';
        return state.status === 'saving' ? 'Saving your voice' : '';
    });

    private recording?: Recording;
    /** Changes when they leave, so slow steps know they're too late. */
    private turn = 0;

    constructor() {
        inject(DestroyRef).onDestroy(() => {
            this.turn++;
            this.recording?.stop();
        });
    }

    protected write(say: string): void {
        this.store.setWords(this.project().id, this.index(), say);
    }

    protected talkOver(): void {
        this.store.setLive(this.project().id, this.index(), false);
    }

    protected listen(): void {
        this.player()?.play();
    }

    protected stop(): void {
        this.recording?.stop();
    }

    protected async talk(): Promise<void> {
        const turn = ++this.turn;
        const project = this.project();
        const index = this.index();
        this.player()?.stop();
        this.focus('h1');
        this.state.set({ status: 'counting', count: COUNT_FROM });
        let stream: MediaStream;
        try {
            stream = await openMicrophone();
        } catch {
            this.notices.show(
                'This page can’t use your microphone. Record with your phone’s voice recorder, then tap “Choose a recording”.'
            );
            this.state.set({ status: 'idle' });
            return;
        }
        try {
            for (let count = COUNT_FROM; count > 0; count--) {
                if (turn !== this.turn) return;
                this.state.set({ status: 'counting', count });
                await new Promise((done) => setTimeout(done, COUNT_STEP_MS));
            }
            if (turn !== this.turn) return;
            this.state.set({ status: 'recording', time: 0 });
            this.focus('.go');
            const recording = record(stream, {
                kind: 'audio',
                maxSeconds: this.scene().seconds,
                onTime: (time) => this.state.set({ status: 'recording', time }),
            });
            this.recording = recording;
            this.player()?.play();
            const file = await recording.done;
            if (turn !== this.turn) return;
            this.player()?.stop();
            this.state.set({ status: 'saving' });
            await this.recordings.keepVoice(
                project,
                index,
                file,
                recording.wasInterrupted
            );
        } catch (error) {
            this.notices.showError(
                error,
                'That recording didn’t work. Please try again.'
            );
        } finally {
            this.player()?.stop();
            stream.getTracks().forEach((track) => track.stop());
            this.recording = undefined;
            if (turn === this.turn) {
                this.state.set({ status: 'idle' });
                this.focus(this.take() ? 'h1' : '.go');
            }
        }
    }

    protected async open(input: HTMLInputElement): Promise<void> {
        const file = input.files?.[0];
        if (!file) return;
        this.state.set({ status: 'saving' });
        await this.recordings.keepVoice(this.project(), this.index(), file);
        // The same file can be picked again.
        input.value = '';
        this.state.set({ status: 'idle' });
        this.focus(this.take() ? 'h1' : '.go');
    }
}
