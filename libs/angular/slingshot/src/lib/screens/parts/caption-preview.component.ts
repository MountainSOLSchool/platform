import {
    Component,
    computed,
    DestroyRef,
    effect,
    type ElementRef,
    inject,
    input,
    output,
    signal,
    viewChild,
} from '@angular/core';
import {
    CAPTION_AREA,
    captionFontOf,
    DEFAULT_CAPTION_STYLE,
} from '../../content/caption-fonts';
import type { CaptionStyle, Project } from '../../model';
import {
    captionBox,
    drawFrame,
    loadCaptionFont,
    type Picture,
} from '../../movie/draw';
import { closeStill, openStill } from '../../movie/still';
import { sceneAt } from '../../movie/time';

const FRAME = { width: 540, height: 960 };
/** How near the center a caption is pulled into it, as a part of the width. */
const PULL = 0.035;
const KEY_STEP = 0.02;
const ARROWS: Record<string, [x: number, y: number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

export type CaptionPlace = Pick<CaptionStyle, 'x' | 'y'>;

const within = (value: number, least: number, most: number) =>
    Math.min(most, Math.max(least, value));

/** The nearest allowed place. `pull` brings it to the center when it's close. */
export function placeCaption(x: number, y: number, pull = 0): CaptionPlace {
    const { left, right, top, bottom } = CAPTION_AREA;
    return {
        x: Math.abs(x - 0.5) < pull ? 0.5 : within(x, left, right),
        y: within(y, top, bottom),
    };
}

/** One moment of the video as it will look, with a caption that can be moved. */
@Component({
    selector: 'sol-caption-preview',
    template: `
        <canvas
            #canvas
            role="img"
            aria-label="Preview of a caption"
            [width]="frame.width"
            [height]="frame.height"
        ></canvas>
        @if (isDragging() && style().x === 0.5) {
            <i></i>
        }
        @if (handle(); as box) {
            <button
                type="button"
                aria-label="Move the caption. Use the arrow keys."
                [class.is-dragging]="isDragging()"
                [style.left.%]="box.left"
                [style.top.%]="box.top"
                [style.width.%]="box.width"
                [style.height.%]="box.height"
                [style.rotate.deg]="style().tilt"
                (pointerdown)="grab($event)"
                (pointermove)="drag($event)"
                (pointerup)="letGo()"
                (pointercancel)="letGo()"
                (keydown)="nudge($event)"
            ></button>
        }
        <span class="unseen" aria-live="polite">{{ spokenPlace() }}</span>
    `,
    styles: `
        :host {
            position: relative;
            display: block;
            overflow: hidden;
            height: 100%;
            aspect-ratio: 9 / 16;
            border-radius: 18px;
            background: var(--panel-2);
        }
        canvas {
            display: block;
            width: 100%;
            height: 100%;
        }
        i {
            position: absolute;
            top: 0;
            bottom: 0;
            left: calc(50% - 1px);
            width: 2px;
            background: var(--sun);
        }
        button {
            position: absolute;
            min-width: 44px;
            min-height: 44px;
            border: 2px dashed #fff;
            border-radius: 10px;
            translate: -50% -50%;
            touch-action: none;
            cursor: grab;
        }
        .is-dragging {
            border-color: var(--sun);
            cursor: grabbing;
        }
        :host button:focus-visible {
            outline-color: var(--sun);
            outline-offset: 1px;
        }
    `,
})
export class CaptionPreviewComponent {
    readonly project = input.required<Project>();
    /** The moment to show, in seconds from the start of the video. */
    readonly time = input.required<number>();
    /** While moving. */
    readonly moved = output<CaptionPlace>();
    /** After letting go. */
    readonly settled = output();

    protected readonly frame = FRAME;
    protected readonly style = computed(
        () => this.project().captionStyle ?? DEFAULT_CAPTION_STYLE
    );
    protected readonly isDragging = signal(false);
    protected readonly spokenPlace = signal('');
    protected readonly handle = signal<
        { left: number; top: number; width: number; height: number } | undefined
    >(undefined);

    private readonly canvas =
        viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
    private readonly picture = signal<Picture | undefined>(undefined);
    /** Counts up when a font arrives, so the caption is drawn again. */
    private readonly fontsLoaded = signal(0);
    private readonly moment = computed(() =>
        sceneAt(this.project(), this.time())
    );
    private readonly clip = computed(
        () => this.project().scenes[this.moment().index]?.clip,
        { equal: (a, b) => JSON.stringify(a) === JSON.stringify(b) }
    );
    private readonly localTime = computed(() => this.moment().localTime);
    private readonly font = computed(() => captionFontOf(this.style()).id);
    private readonly words = computed(() =>
        this.project()
            .scenes.map(({ say }) => say)
            .join('')
    );
    private grabbed?: { x: number; y: number; from: CaptionPlace };

    constructor() {
        effect((onCleanup) => {
            const clip = this.clip();
            const localTime = this.localTime();
            let isLate = false;
            let still: Picture | undefined;
            onCleanup(() => {
                isLate = true;
                closeStill(still);
            });
            this.picture.set(undefined);
            if (!clip) return;
            openStill(clip, localTime, FRAME)
                .then((opened) => {
                    still = opened;
                    if (isLate) closeStill(opened);
                    else this.picture.set(opened);
                })
                .catch(() => undefined);
        });
        effect((onCleanup) => {
            const style = { ...DEFAULT_CAPTION_STYLE, font: this.font() };
            let isLate = false;
            onCleanup(() => (isLate = true));
            void loadCaptionFont(style, this.words()).then(() => {
                if (!isLate) this.fontsLoaded.update((count) => count + 1);
            });
        });
        effect((onCleanup) => {
            this.project();
            this.time();
            this.picture();
            this.fontsLoaded();
            const next = requestAnimationFrame(() => this.draw());
            onCleanup(() => cancelAnimationFrame(next));
        });
        inject(DestroyRef).onDestroy(() => {
            const canvas = this.canvas().nativeElement;
            canvas.width = canvas.height = 0;
        });
    }

    protected grab(event: PointerEvent): void {
        const box = this.handle();
        if (!box || !event.isPrimary) return;
        (event.target as HTMLElement).setPointerCapture(event.pointerId);
        // From where it shows, which can be a little inside its chosen place.
        const from = { x: box.left / 100, y: box.top / 100 };
        this.grabbed = { x: event.clientX, y: event.clientY, from };
    }

    protected drag(event: PointerEvent): void {
        if (!this.grabbed || !event.isPrimary) return;
        const { x, y, from } = this.grabbed;
        const { width, height } =
            this.canvas().nativeElement.getBoundingClientRect();
        const [right, down] = [event.clientX - x, event.clientY - y];
        // A tap that trembles isn't a move.
        if (!this.isDragging() && Math.hypot(right, down) < 4) return;
        this.isDragging.set(true);
        this.moved.emit(
            placeCaption(from.x + right / width, from.y + down / height, PULL)
        );
    }

    protected letGo(): void {
        this.grabbed = undefined;
        if (!this.isDragging()) return;
        this.isDragging.set(false);
        this.settled.emit();
    }

    protected nudge(event: KeyboardEvent): void {
        const arrow = ARROWS[event.key];
        if (!arrow) return;
        event.preventDefault();
        const { x, y } = this.style();
        const place = placeCaption(
            x + arrow[0] * KEY_STEP,
            y + arrow[1] * KEY_STEP,
            KEY_STEP / 2
        );
        this.moved.emit(place);
        this.settled.emit();
        this.spokenPlace.set(
            `${Math.round(place.x * 100)}% across, ${Math.round(place.y * 100)}% down`
        );
    }

    private draw(): void {
        const context = this.canvas().nativeElement.getContext('2d');
        if (!context) return;
        const [project, time] = [this.project(), this.time()];
        drawFrame(context, project, time, this.picture(), undefined);
        const box = captionBox(context, project, time);
        this.handle.set(
            box && {
                left: (box.x / FRAME.width) * 100,
                top: (box.y / FRAME.height) * 100,
                width: (box.width / FRAME.width) * 100,
                height: (box.height / FRAME.height) * 100,
            }
        );
    }
}
