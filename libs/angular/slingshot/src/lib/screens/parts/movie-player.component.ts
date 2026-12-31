import {
    Component,
    computed,
    effect,
    type ElementRef,
    inject,
    NgZone,
    DestroyRef,
    input,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import type { Project, Scene } from '../../model';
import { Player } from '../../movie';
import { IconComponent } from './icon.component';

const REBUILD_DELAY_MS = 500;
/** How often `time` changes while playing. */
const TIME_STEP = 0.1;

/** Plays the whole video, or one scene of it, from the clips on the phone. */
@Component({
    selector: 'sol-movie-player',
    imports: [IconComponent],
    template: `
        <canvas #canvas role="img" [attr.aria-label]="label()"></canvas>
        @if (hasButton()) {
            <button
                type="button"
                [class.is-playing]="isPlaying()"
                [attr.aria-label]="
                    (isPlaying() ? 'Stop' : 'Play') + (name() && ', ' + name())
                "
                (click)="toggle()"
            >
                <span><sol-icon name="play" /></span>
            </button>
        }
    `,
    styles: `
        :host {
            position: relative;
            display: block;
            overflow: hidden;
            height: var(--player-height, 48vh);
            max-width: 100%;
            aspect-ratio: 9 / 16;
            margin: 0 auto;
            border-radius: 24px;
            background: var(--panel-2);
        }
        canvas {
            display: block;
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
        button {
            position: absolute;
            inset: 0;
            display: grid;
            place-items: center;
            width: 100%;
        }
        button:focus-visible {
            outline-offset: -6px;
            border-radius: 30px;
        }
        span {
            display: grid;
            place-items: center;
            width: 76px;
            height: 76px;
            border-radius: 50%;
            background: var(--sun);
            color: var(--dark);
            --icon: 32px;
            --icon-fill: currentColor;
            --icon-line: 0;
        }
        .is-playing span {
            opacity: 0;
        }
    `,
})
export class MoviePlayerComponent {
    readonly project = input.required<Project>();
    /** Only this scene, counting from 0. The whole video when left out. */
    readonly scene = input<number>();
    /** Only from one moment to another, in seconds of the whole video. */
    readonly between = input<[from: number, to: number]>();
    readonly isSilent = input(false);
    readonly hasButton = input(true);
    /** Tells two players on one screen apart. */
    readonly name = input('');
    readonly started = output();
    /** Names of scenes that should have sound but don't, once that's known. */
    readonly missingSound = output<string[]>();

    /** The moment shown, in seconds of the whole video. */
    readonly time = signal(0);

    protected readonly isPlaying = signal(false);
    readonly playing = this.isPlaying.asReadonly();
    protected readonly label = computed(() => {
        const scene = this.project().scenes[this.scene() ?? -1];
        return scene ? `Preview of “${scene.name}”` : 'Preview of your video';
    });

    private readonly canvas =
        viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    /** What the picture and sound depend on. Ticking a box isn't part of it. */
    private readonly content = computed(() => {
        const { scenes, captions, captionStyle, music } = this.project();
        const scene = this.scene();
        const plain = (s: Scene) => ({
            ...s,
            effect: undefined,
            cut: undefined,
        });
        return JSON.stringify([
            this.between(),
            captions,
            captionStyle,
            music,
            scene ?? 'all',
            this.isSilent(),
            scenes.map((s, k) =>
                scene === undefined || scene === k ? plain(s) : s.seconds
            ),
        ]);
    });
    /** Heard at once, without starting over. */
    private readonly looks = computed(() => {
        const { levels, isEffectMuted, scenes } = this.project();
        return JSON.stringify([
            levels,
            isEffectMuted,
            scenes.map(({ effect, cut }) => [effect, cut]),
        ]);
    });
    private readonly zone = inject(NgZone);
    private player?: Player;
    private playedLooks?: string;
    private isStale = true;

    constructor() {
        effect((onCleanup) => {
            this.content();
            // Rebuilding opens every clip again, so wait for a pause in typing.
            this.isStale = true;
            this.zone.runOutsideAngular(() => {
                const timer = setTimeout(
                    () => this.rebuild(),
                    this.player ? REBUILD_DELAY_MS : 0
                );
                onCleanup(() => clearTimeout(timer));
            });
        });
        effect(() => {
            const looks = this.looks();
            if (!this.player || looks === this.playedLooks) return;
            this.playedLooks = looks;
            this.player.restyle(untracked(this.project));
        });
        inject(DestroyRef).onDestroy(() => {
            this.player?.destroy();
            this.player = undefined;
        });
    }

    play(): void {
        this.isPlaying.set(false);
        this.rebuild();
        this.isPlaying.set(true);
        this.started.emit();
        // Phones only allow sound that starts within the tap itself.
        this.zone.runOutsideAngular(() => void this.player?.play());
    }

    stop(): void {
        this.player?.stop();
        this.showTime();
        this.isPlaying.set(false);
    }

    /** Goes to a moment of the whole video, and plays on if it was playing. */
    seek(t: number): void {
        if (!this.player) {
            this.time.set(t);
            return;
        }
        this.zone.runOutsideAngular(() => this.player?.seek(t));
        this.showTime();
    }

    /** Shows the picture a clip would start with, before it's chosen. */
    showStart(start: number): void {
        this.stop();
        this.player?.showStart(this.scene() ?? 0, start);
        this.showTime();
    }

    protected toggle(): void {
        if (this.isPlaying()) this.stop();
        else this.play();
    }

    private showTime(): void {
        if (this.player) this.time.set(this.player.time);
    }

    private rebuild(): void {
        if (!this.isStale) return;
        this.isStale = false;
        const wasPlaying = this.isPlaying();
        this.player?.destroy();
        this.isPlaying.set(false);
        const project = this.project();
        const index = this.scene();
        const between = this.between();
        const from = project.scenes
            .slice(0, index ?? 0)
            .reduce((sum, { seconds }) => sum + seconds, 0);
        const options = {
            at: this.time(),
            isSilent: this.isSilent(),
            ...(index === undefined
                ? {}
                : { from, to: from + project.scenes[index].seconds }),
            ...(between ? { from: between[0], to: between[1] } : {}),
        };
        // Its many frames change nothing Angular has to look at.
        const player = this.zone.runOutsideAngular(
            () => new Player(project, this.canvas().nativeElement, options)
        );
        this.player = player;
        this.playedLooks = this.looks();
        this.showTime();
        player.onEnd = () => {
            this.showTime();
            this.isPlaying.set(false);
        };
        player.onTime = (t) => {
            if (Math.abs(t - this.time()) >= TIME_STEP) this.time.set(t);
        };
        void player.ready.then(() => {
            if (this.player === player) {
                this.missingSound.emit(player.missingSound);
            }
        });
        if (wasPlaying) this.play();
    }
}
