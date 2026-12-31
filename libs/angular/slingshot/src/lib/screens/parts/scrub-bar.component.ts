import {
    Component,
    computed,
    ElementRef,
    inject,
    input,
    output,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { CARD_SECONDS, type Project } from '../../model';
import { totalSeconds } from '../../movie';
import { ClipPictures } from '../../state/clip-pictures';
import { IconComponent } from './icon.component';
import { cssUrl } from './minute-bar.component';

/** A finger that moves less than this was a tap. */
const TAP_PIXELS = 6;
/** Going back shortly after a scene began means the scene before it. */
const JUST_BEGUN = 1;
const LAST_MOMENT = 0.05;

/** The whole video as a strip: drag to any moment, or tap a scene to go to it. */
@Component({
    selector: 'sol-scrub-bar',
    imports: [IconComponent, RouterLink],
    template: `
        <div
            #strip
            class="strip"
            role="slider"
            tabindex="0"
            aria-label="Place in the video"
            aria-valuemin="0"
            [attr.aria-valuemax]="total()"
            [attr.aria-valuenow]="time().toFixed(1)"
            [attr.aria-valuetext]="spoken()"
            (pointerdown)="press($event)"
            (pointermove)="drag($event)"
            (pointerup)="lift($event)"
            (pointercancel)="pressed = undefined"
            (keydown)="step($event)"
        >
            @for (part of parts(); track $index) {
                <span
                    [class.is-card]="!part.path"
                    [class.is-current]="$index === current()"
                    [style.flex-grow]="part.seconds"
                    [style.background-image]="part.picture"
                ></span>
            }
            <i [style.left.%]="(time() / total()) * 100"></i>
        </div>
        <div class="line">
            <button
                type="button"
                class="round"
                aria-label="Previous scene"
                [disabled]="time() === 0"
                (click)="previous()"
            >
                <sol-icon name="back" />
            </button>
            <p>
                <b>{{ parts()[current()].name }}</b>
                <span aria-hidden="true"
                    >{{ clock(time()) }} of {{ clock(total()) }}
                    @if (parts()[current()].path; as path) {
                        · <a [routerLink]="path">Change this scene</a>
                    }
                </span>
            </p>
            <button
                type="button"
                class="round next"
                aria-label="Next scene"
                [disabled]="current() === parts().length - 1"
                (click)="next()"
            >
                <sol-icon name="back" />
            </button>
        </div>
    `,
    styles: `
        :host {
            display: grid;
            gap: 10px;
        }
        .strip {
            position: relative;
            display: flex;
            gap: 3px;
            height: 54px;
            cursor: pointer;
            /* Up and down still scrolls the page. */
            touch-action: pan-y;
            user-select: none;
        }
        .strip:focus-visible {
            outline: 3px solid var(--accent);
            outline-offset: 5px;
            border-radius: 9px;
        }
        .strip span {
            flex: 1 1 0;
            border-radius: 9px;
            background: var(--panel-2) center / cover;
            opacity: 0.6;
        }
        .strip .is-card {
            background: #006633;
        }
        .strip .is-current {
            opacity: 1;
        }
        i {
            position: absolute;
            top: -5px;
            bottom: -5px;
            width: 6px;
            margin-left: -3px;
            border: 1px solid #fff;
            border-radius: 6px;
            background: var(--ink);
            pointer-events: none;
        }
        p {
            display: grid;
            flex: 1;
            gap: 2px;
            text-align: center;
            font-size: 15px;
            font-variant-numeric: tabular-nums;
        }
        b {
            font-size: 18px;
            font-weight: 900;
        }
        .round:disabled {
            color: #7d95a2;
            cursor: default;
        }
        .next sol-icon {
            transform: scaleX(-1);
        }
    `,
})
export class ScrubBarComponent {
    private readonly pictures = inject(ClipPictures);
    private readonly strip =
        viewChild.required<ElementRef<HTMLElement>>('strip');

    readonly project = input.required<Project>();
    /** Seconds since the video began. */
    readonly time = input.required<number>();
    /** Where they want to be. */
    readonly moved = output<number>();

    protected readonly total = computed(() => totalSeconds(this.project()));
    protected readonly parts = computed(() => {
        const { id, scenes } = this.project();
        let start = 0;
        const parts = scenes.map(({ name, seconds, clip }, k) => {
            const part = {
                name,
                seconds,
                start,
                picture: cssUrl(this.pictures.of(clip)),
                path: ['/slingshot', id, 'film', `${k + 1}`],
            };
            start += seconds;
            return part;
        });
        const card = {
            name: 'Mountain SOL credit',
            seconds: CARD_SECONDS,
            start,
            picture: '',
            path: undefined,
        };
        return [...parts, card];
    });
    protected readonly current = computed(() => this.partAt(this.time()));
    protected readonly spoken = computed(
        () =>
            `${this.parts()[this.current()].name}, ${Math.floor(this.time())} of ${this.total()} seconds`
    );

    protected pressed?: { x: number; isDrag: boolean };

    protected press(event: PointerEvent): void {
        if (event.button) return;
        this.strip().nativeElement.setPointerCapture(event.pointerId);
        this.pressed = { x: event.clientX, isDrag: false };
    }

    protected drag({ clientX }: PointerEvent): void {
        if (!this.pressed) return;
        this.pressed.isDrag ||= Math.abs(clientX - this.pressed.x) > TAP_PIXELS;
        if (this.pressed.isDrag) this.go(this.timeAt(clientX));
    }

    protected lift({ clientX }: PointerEvent): void {
        const { pressed } = this;
        this.pressed = undefined;
        if (!pressed || pressed.isDrag) return;
        this.go(this.parts()[this.partAt(this.timeAt(clientX))].start);
    }

    protected step(event: KeyboardEvent): void {
        const steps: Record<string, () => void> = {
            ArrowRight: () => this.go(this.time() + 1),
            ArrowUp: () => this.go(this.time() + 1),
            ArrowLeft: () => this.go(this.time() - 1),
            ArrowDown: () => this.go(this.time() - 1),
            PageUp: () => this.next(),
            PageDown: () => this.previous(),
            Home: () => this.go(0),
            End: () => this.go(this.total()),
        };
        if (!steps[event.key]) return;
        event.preventDefault();
        steps[event.key]();
    }

    protected previous(): void {
        const { start } = this.parts()[this.current()];
        const hasJustBegun = this.time() - start < JUST_BEGUN;
        const index = this.current() - (hasJustBegun ? 1 : 0);
        this.go(this.parts()[Math.max(0, index)].start);
    }

    protected next(): void {
        const part = this.parts()[this.current() + 1];
        if (part) this.go(part.start);
    }

    protected clock(seconds: number): string {
        const whole = Math.floor(seconds);
        return `${Math.floor(whole / 60)}:${`${whole % 60}`.padStart(2, '0')}`;
    }

    private go(time: number): void {
        const last = this.total() - LAST_MOMENT;
        this.moved.emit(Math.min(last, Math.max(0, time)));
    }

    private timeAt(clientX: number): number {
        const { left, width } =
            this.strip().nativeElement.getBoundingClientRect();
        return width ? ((clientX - left) / width) * this.total() : 0;
    }

    private partAt(time: number): number {
        const begun = this.parts().filter(({ start }) => time >= start);
        return Math.max(0, begun.length - 1);
    }
}
