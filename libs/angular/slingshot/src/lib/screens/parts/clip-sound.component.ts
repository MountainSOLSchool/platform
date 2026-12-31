import {
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    untracked,
} from '@angular/core';
import { layoutOf } from '../../content/layouts';
import type { Project, VideoClip } from '../../model';
import {
    type ClipSound,
    clipSoundOf,
    needsReview,
    voiceWarning,
} from '../../state/project';
import { Notices } from '../../state/notices';
import { SlingshotStore } from '../../state/slingshot-store';
import { injectFocus } from './focus';
import { IconComponent } from './icon.component';
import { MoviePlayerComponent } from './movie-player.component';

/** Whether a clip's own sound is heard, and how loud. */
@Component({
    selector: 'sol-clip-sound',
    imports: [IconComponent, MoviePlayerComponent],
    styleUrl: 'clip-step.css',
    template: `
        <div class="scroll">
            <div class="line top small beside">
                <sol-movie-player
                    #player
                    [project]="project()"
                    [scene]="index()"
                    [hasButton]="false"
                />
                <div>
                    <h1 id="question" tabindex="-1">
                        <small
                            >Scene {{ index() + 1
                            }}{{
                                isNew() && hasPart() ? ', step 2 of 2' : ''
                            }}</small
                        >
                        {{
                            hasSound()
                                ? 'What should people hear?'
                                : 'This clip has no sound'
                        }}
                    </h1>
                    <button
                        type="button"
                        class="pill"
                        (click)="
                            player.playing() ? player.stop() : player.play()
                        "
                    >
                        <sol-icon [name]="player.playing() ? 'stop' : 'play'" />
                        {{ player.playing() ? 'Stop' : 'Play' }}
                    </button>
                </div>
            </div>
            @if (hasSound()) {
                <div
                    class="choices"
                    role="radiogroup"
                    aria-labelledby="question"
                >
                    @for (choice of choices(); track choice.sound) {
                        <label [class.is-picked]="picked() === choice.sound">
                            <input
                                type="radio"
                                name="clip-sound"
                                [checked]="picked() === choice.sound"
                                (change)="pick(choice.sound)"
                            />
                            <span>
                                <b>{{ choice.name }}</b>
                                <span>{{ choice.about }}</span>
                                @if (choice.isPlanned) {
                                    <em>Planned for this scene</em>
                                }
                            </span>
                        </label>
                    }
                </div>
            } @else {
                <p>
                    @if (scene().voice) {
                        People hear your voice recording in this scene.
                    } @else {
                        You can record your voice for this scene in the next
                        stage, Voice.
                    }
                </p>
            }
        </div>
        <div class="foot">
            <button
                type="button"
                class="go"
                [disabled]="hasSound() && !picked()"
                (click)="finish()"
            >
                @if (hasSound() && !picked()) {
                    Choose one to go on
                } @else {
                    {{ isNew() ? 'Use this clip' : 'Done' }}
                }
            </button>
            @if (isNew()) {
                @if (hasPart()) {
                    <button type="button" class="alt" (click)="part.emit()">
                        Back to the part to use
                    </button>
                } @else {
                    <button type="button" class="alt" (click)="another.emit()">
                        Choose a different clip
                    </button>
                }
            }
        </div>
    `,
})
export class ClipSoundComponent {
    private readonly focus = injectFocus();
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);

    readonly project = input.required<Project>();
    readonly index = input.required<number>();
    readonly clip = input.required<VideoClip>();
    readonly hasSound = input.required<boolean>();
    /** Whether choosing the part came before this. */
    readonly hasPart = input.required<boolean>();
    readonly isNew = input.required<boolean>();
    readonly done = output();
    readonly part = output();
    readonly another = output();

    protected readonly scene = computed(
        () => this.project().scenes[this.index()]
    );
    /** Nothing is picked for them on a new clip. */
    protected readonly picked = linkedSignal<string, ClipSound | undefined>({
        source: () => this.clip().key,
        computation: () =>
            untracked(() =>
                needsReview(this.clip()) ? undefined : clipSoundOf(this.scene())
            ),
    });
    protected readonly choices = computed(() => {
        const { layoutId } = this.project();
        const hasVoice = !!this.scene().voice;
        const planned = layoutOf(layoutId)?.scenes[this.index()];
        const choices: {
            sound: ClipSound;
            name: string;
            about: string;
            isPlanned?: boolean;
        }[] = [
            {
                sound: 'talking',
                name: 'Talking in the clip',
                about: hasVoice
                    ? 'Your voice recording is kept but not heard.'
                    : 'No voice recording needed.',
                isPlanned: planned?.live,
            },
            {
                sound: 'background',
                name: 'Its background sound',
                about: hasVoice
                    ? 'Quiet, under your voice.'
                    : 'Quiet. Record your voice later.',
            },
            {
                sound: 'none',
                name: 'No sound from the clip',
                about: hasVoice
                    ? 'People hear your voice.'
                    : 'Record your voice later.',
            },
        ];
        return choices;
    });

    constructor() {
        // It can appear a moment after the screen did.
        this.focus('h1');
    }

    protected pick(sound: ClipSound): void {
        this.picked.set(sound);
        const { id } = this.project();
        this.store.setLive(id, this.index(), sound === 'talking');
        this.store.muteClip(id, this.index(), sound === 'none');
        // The inputs only follow once Angular has been around.
        const after = this.store.find(id)?.scenes[this.index()];
        const warning = after && voiceWarning(after);
        if (warning) this.notices.show(warning);
    }

    protected finish(): void {
        // Talking that isn't in the clip would leave the scene silent.
        if (!this.hasSound() && this.scene().live) {
            this.store.setLive(this.project().id, this.index(), false);
        }
        this.done.emit();
    }
}
