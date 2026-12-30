import {
    Component,
    computed,
    effect,
    type ElementRef,
    input,
    linkedSignal,
    output,
    viewChild,
} from '@angular/core';
import type { VideoClip } from '../../model';
import { drawFilmstrip } from '../../movie';

/** Picks which part of a longer clip to use, by sliding a gold box. */
@Component({
    selector: 'sol-trim-strip',
    template: `
        <canvas #strip aria-hidden="true"></canvas>
        <i
            [style.left.%]="(start() / clip().duration) * 100"
            [style.width.%]="(seconds() / clip().duration) * 100"
        ></i>
        <input
            type="range"
            min="0"
            step="0.1"
            aria-label="Where the clip starts"
            [attr.aria-valuetext]="start().toFixed(1) + ' seconds in'"
            [max]="latest()"
            [value]="start()"
            (input)="slide($event)"
            (change)="chosen.emit(start())"
        />
    `,
    styles: `
        :host {
            position: relative;
            display: block;
            height: 64px;
            overflow: hidden;
            border-radius: 16px;
            background: var(--panel-2);
        }
        canvas {
            display: block;
            width: 100%;
            height: 100%;
            opacity: 0.55;
        }
        i {
            position: absolute;
            top: 0;
            bottom: 0;
            border: 4px solid var(--blue);
            border-radius: 14px;
            background: rgb(31 104 145 / 14%);
            pointer-events: none;
        }
        input {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            margin: 0;
            opacity: 0;
            cursor: grab;
        }
        :host:focus-within {
            outline: 3px solid var(--blue);
            outline-offset: 3px;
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
        (this.clip().duration - this.seconds()).toFixed(2)
    );

    private readonly strip =
        viewChild.required<ElementRef<HTMLCanvasElement>>('strip');
    private readonly key = computed(() => this.clip().key);

    constructor() {
        let drawn = '';
        effect(() => {
            const clip = this.clip();
            // Moving the start doesn't change the pictures.
            if (drawn === this.key()) return;
            drawn = clip.key;
            void drawFilmstrip(clip, this.strip().nativeElement).catch(
                () => undefined
            );
        });
    }

    protected slide({ target }: Event): void {
        this.start.set((target as HTMLInputElement).valueAsNumber);
        this.moved.emit(this.start());
    }
}
