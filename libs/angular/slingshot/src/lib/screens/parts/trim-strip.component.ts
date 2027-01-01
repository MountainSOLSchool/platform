import {
    Component,
    computed,
    effect,
    ElementRef,
    input,
    linkedSignal,
    output,
    viewChild,
} from '@angular/core';
import type { VideoClip } from '../../model';
import { drawFilmstrip } from '../../movie';
import { IconComponent } from './icon.component';

const STEP = 0.1;

interface Drag {
    /** Where the finger went down, until it moves. */
    tapX?: number;
    fromX: number;
    fromStart: number;
}

/** Picks which part of a longer clip to use, by sliding a box over it. */
@Component({
    selector: 'sol-trim-strip',
    imports: [IconComponent],
    template: `
        <div
            #track
            class="track"
            (pointerdown)="grab($event)"
            (pointermove)="drag($event)"
            (pointerup)="drop()"
            (pointercancel)="giveUp()"
        >
            <canvas #strip aria-hidden="true"></canvas>
            <i
                #box
                [style.--part.%]="(seconds() / clip().duration) * 100"
                [style.--at]="latest() ? start() / latest() : 0"
                ><b></b
            ></i>
            <input
                type="range"
                min="0"
                step="0.1"
                aria-label="Where the part starts"
                [attr.aria-valuetext]="start().toFixed(1) + ' seconds in'"
                [max]="latest()"
                [value]="start()"
                (input)="slide($event)"
                (change)="choose(start())"
            />
        </div>
        <div class="line spread">
            <button
                type="button"
                class="pill"
                aria-label="Start 0.1 seconds earlier"
                [disabled]="start() <= 0"
                (click)="nudge(-1)"
            >
                <sol-icon name="back" /> 0.1s
            </button>
            <span role="status">
                <span class="unseen">The part goes from</span>
                {{ start().toFixed(1) }} to
                {{ (start() + seconds()).toFixed(1) }}
                <small>of {{ clip().duration.toFixed(1) }}s</small>
            </span>
            <button
                type="button"
                class="pill"
                aria-label="Start 0.1 seconds later"
                [disabled]="start() >= latest()"
                (click)="nudge(1)"
            >
                0.1s <sol-icon name="forward" />
            </button>
        </div>
    `,
    styles: `
        :host {
            --frame: var(--blue);
            display: grid;
            gap: 10px;
        }
        @media (prefers-color-scheme: dark) {
            :host {
                --frame: #3d8fbd;
            }
        }
        .track {
            position: relative;
            height: 76px;
            overflow: hidden;
            border-radius: 16px;
            background: var(--panel-2);
            cursor: grab;
            touch-action: pan-y;
            user-select: none;
            -webkit-user-select: none;
        }
        canvas {
            display: block;
            width: 100%;
            height: 100%;
        }
        i {
            --width: max(34px, var(--part));
            position: absolute;
            top: 0;
            bottom: 0;
            left: calc((100% - var(--width)) * var(--at));
            display: grid;
            place-items: center;
            width: var(--width);
            border: 5px solid var(--frame);
            border-radius: 16px;
            box-shadow: 0 0 0 100vmax var(--veil);
        }
        /* Something to hold on to. */
        b {
            width: 22px;
            height: 36px;
            border: solid var(--frame);
            border-width: 8px 5px;
            border-radius: 8px;
            background: linear-gradient(
                    90deg,
                    #fff 33%,
                    #0000 33% 67%,
                    #fff 67%
                )
                var(--frame);
        }
        /* For keyboards and screen readers. Fingers move the box itself. */
        input {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            margin: 0;
            opacity: 0;
            pointer-events: none;
        }
        .track:has(:focus-visible) {
            outline: 3px solid var(--accent);
            outline-offset: 3px;
        }
        .pill {
            --icon: 18px;
            flex: none;
            padding: 6px 12px;
        }
        .pill:disabled {
            color: #7d95a2;
            cursor: default;
        }
        small {
            display: block;
        }
        [role='status'] {
            font-weight: 800;
            line-height: 1.15;
            text-align: center;
        }
    `,
})
export class TrimStripComponent {
    readonly clip = input.required<VideoClip>();
    readonly seconds = input.required<number>();
    /** While sliding. */
    readonly moved = output<number>();
    /** After letting go. */
    readonly chosen = output<number>();

    protected readonly start = linkedSignal(() => this.clip().start);
    protected readonly latest = computed(() =>
        Math.max(0, this.clip().duration - this.seconds())
    );

    private readonly strip =
        viewChild.required<ElementRef<HTMLCanvasElement>>('strip');
    private readonly track =
        viewChild.required<ElementRef<HTMLElement>>('track');
    private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
    private held?: Drag;

    constructor() {
        let drawn = '';
        effect(() => {
            const clip = this.clip();
            // Moving the start doesn't change the pictures.
            if (drawn === clip.key) return;
            drawn = clip.key;
            void drawFilmstrip(clip, this.strip().nativeElement).catch(
                () => undefined
            );
        });
    }

    protected slide({ target }: Event): void {
        this.show((target as HTMLInputElement).valueAsNumber);
    }

    protected nudge(direction: number): void {
        this.show(this.start() + direction * STEP);
        this.choose(this.start());
    }

    protected choose(start: number): void {
        this.chosen.emit(start);
    }

    protected grab(event: PointerEvent): void {
        if (!event.isPrimary || event.button) return;
        this.track().nativeElement.setPointerCapture(event.pointerId);
        const box = this.box().nativeElement.getBoundingClientRect();
        const isOnBox = event.clientX >= box.left && event.clientX <= box.right;
        this.held = {
            // Used once they let go, as it can also be the start of a scroll.
            tapX: event.clientX,
            // A tap beside the box brings its middle there.
            fromX: isOnBox ? event.clientX : box.left + box.width / 2,
            fromStart: this.start(),
        };
    }

    protected drag({ clientX }: PointerEvent): void {
        if (!this.held) return;
        this.held.tapX = undefined;
        this.follow(clientX);
    }

    protected drop(): void {
        if (!this.held) return;
        const { tapX } = this.held;
        if (tapX !== undefined) this.follow(tapX);
        this.held = undefined;
        this.choose(this.start());
    }

    /** The browser took over to scroll the page. */
    protected giveUp(): void {
        if (!this.held) return;
        this.show(this.held.fromStart);
        this.held = undefined;
    }

    private follow(clientX: number): void {
        if (!this.held) return;
        const room =
            this.track().nativeElement.clientWidth -
            this.box().nativeElement.offsetWidth;
        if (room <= 0) return;
        const { fromX, fromStart } = this.held;
        this.show(fromStart + ((clientX - fromX) / room) * this.latest());
    }

    private show(start: number): void {
        const rounded = Math.round(start * 10) / 10;
        this.start.set(Math.min(this.latest(), Math.max(0, rounded)));
        this.moved.emit(this.start());
    }
}
