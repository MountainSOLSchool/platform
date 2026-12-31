import {
    Component,
    ElementRef,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import type { Place } from '../../model';

const KEY_STEP = 0.02;
const ARROWS: Record<string, [x: number, y: number]> = {
    ArrowLeft: [-1, 0],
    ArrowRight: [1, 0],
    ArrowUp: [0, -1],
    ArrowDown: [0, 1],
};

const inside = (value: number) => Math.min(0.97, Math.max(0.03, value));

/** Handles over the picture, one for each place an effect needs. */
@Component({
    selector: 'sol-effect-places',
    template: `
        @for (place of places(); track $index) {
            <button
                type="button"
                [attr.aria-label]="
                    'Move: ' + names()[$index] + '. Use the arrow keys.'
                "
                [class.is-dragging]="dragged() === $index"
                [style.left.%]="place.x * 100"
                [style.top.%]="place.y * 100"
                (pointerdown)="grab($event, $index)"
                (pointermove)="drag($event)"
                (pointerup)="letGo()"
                (pointercancel)="letGo()"
                (keydown)="nudge($event, $index)"
            ></button>
        }
    `,
    styles: `
        :host {
            position: absolute;
            inset: 0;
            pointer-events: none;
        }
        button {
            position: absolute;
            width: 52px;
            height: 52px;
            border: 3px dashed #fff;
            border-radius: 50%;
            box-shadow: 0 0 0 2px #0006;
            translate: -50% -50%;
            pointer-events: auto;
            touch-action: none;
            cursor: grab;
        }
        .is-dragging {
            border-color: var(--sun);
            cursor: grabbing;
        }
        :host button:focus-visible {
            outline-color: var(--sun);
        }
    `,
})
export class EffectPlacesComponent {
    readonly places = input.required<Place[]>();
    readonly names = input.required<string[]>();
    readonly moved = output<Place[]>();
    /** After letting go. */
    readonly settled = output();

    protected readonly dragged = signal<number | undefined>(undefined);
    private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
    /** From the finger to the middle of the handle. */
    private offset = { x: 0, y: 0 };

    protected grab(event: PointerEvent, index: number): void {
        if (!event.isPrimary) return;
        (event.target as HTMLElement).setPointerCapture(event.pointerId);
        const finger = this.placeOf(event);
        const { x, y } = this.places()[index];
        this.offset = { x: x - finger.x, y: y - finger.y };
        this.dragged.set(index);
    }

    protected drag(event: PointerEvent): void {
        const index = this.dragged();
        if (index === undefined || !event.isPrimary) return;
        const { x, y } = this.placeOf(event);
        this.move(index, { x: x + this.offset.x, y: y + this.offset.y });
    }

    protected letGo(): void {
        if (this.dragged() === undefined) return;
        this.dragged.set(undefined);
        this.settled.emit();
    }

    protected nudge(event: KeyboardEvent, index: number): void {
        const arrow = ARROWS[event.key];
        if (!arrow) return;
        event.preventDefault();
        const { x, y } = this.places()[index];
        this.move(index, {
            x: x + arrow[0] * KEY_STEP,
            y: y + arrow[1] * KEY_STEP,
        });
        this.settled.emit();
    }

    private move(index: number, { x, y }: Place): void {
        this.moved.emit(
            this.places().map((place, k) =>
                k === index ? { x: inside(x), y: inside(y) } : place
            )
        );
    }

    private placeOf({ clientX, clientY }: PointerEvent): Place {
        const { left, top, width, height } =
            this.host.nativeElement.getBoundingClientRect();
        return { x: (clientX - left) / width, y: (clientY - top) / height };
    }
}
