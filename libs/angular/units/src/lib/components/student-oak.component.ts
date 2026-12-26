import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    signal,
    viewChild,
    viewChildren,
} from '@angular/core';
import type { SemesterClass } from '@sol/classes/domain';
import {
    between,
    ease,
    type Shot,
    shotOf,
    whereReading,
} from '../utilities/oak-camera';
import {
    drawStudentOak,
    symbolPath,
    symbolTint,
} from '../utilities/oak-picture';
import type { OakStop, StudentOak } from '../utilities/student-oak';

const TRIP_MS = 1300;
/** Room for the name tags above and below a limb. */
const TAGS_HEIGHT = 44;

/**
 * A student's oak. The words scroll, and the picture stays put beside or above
 * them and moves to whatever is being read. Tapping a branch goes there. All of
 * it is in the words too, so the picture is hidden from screen readers.
 */
@Component({
    selector: 'sol-student-oak',
    changeDetection: ChangeDetectionStrategy.OnPush,
    styleUrl: './student-oak.component.css',
    template: `
        <div
            #view
            class="view"
            aria-hidden="true"
            [class.crowded]="oak().isYoung"
            [class.missing]="!picture().isWorthShowing"
        >
            <div #camera class="camera">
                <svg
                    class="land"
                    viewBox="-9000 -1000 20000 5000"
                    [style.top.px]="picture().ground - 1008"
                >
                    <path
                        fill="#a9d1b3"
                        d="M-9000 -210C-6000 -420 -3200 -120 -1200 -230S1700 -330 3000 -220S8000 -420 11000 -200V4000H-9000Z"
                    />
                    <path
                        fill="#3f8a55"
                        d="M-9000 -30C-5000 -90 -1500 6 700 -26S6000 -80 11000 -24V4000H-9000Z"
                    />
                    <path
                        fill="#2c6b43"
                        d="M430 34C800 -10 1500 4 1960 40C1500 92 800 100 430 34Z"
                    />
                </svg>
                <img
                    class="tree"
                    alt=""
                    [src]="image()"
                    [style.left.px]="picture().box[0]"
                    [style.top.px]="picture().box[1]"
                    [style.width.px]="picture().box[2] - picture().box[0]"
                    [style.height.px]="picture().box[3] - picture().box[1]"
                />
                @for (target of targets(); track target.stop.id) {
                    <button
                        type="button"
                        class="target"
                        tabindex="-1"
                        [class]="pathClass(target.stop)"
                        [style.left.px]="target.box[0]"
                        [style.top.px]="target.box[1]"
                        [style.width.px]="target.box[2] - target.box[0]"
                        [style.height.px]="target.box[3] - target.box[1]"
                        (click)="goTo(target.stop.id)"
                    >
                        <span
                            [class]="picture().tags[target.stop.id]"
                            [class.choice]="target.stop.id.endsWith('/choice')"
                            >{{ target.stop.tag ?? target.stop.title }}</span
                        >
                    </button>
                }
            </div>
        </div>
        <div class="stops">
            @for (stop of oak().stops; track stop.id) {
                <section
                    #stopElement
                    class="stop"
                    tabindex="-1"
                    [class]="pathClass(stop)"
                    [class.home]="$first"
                    [attr.aria-label]="stop.title"
                >
                    @if ($first) {
                        <h1>{{ stop.title }}</h1>
                    } @else {
                        <div class="crumbs">
                            @for (crumb of stop.crumbs; track crumb) {
                                @if (!$first) {
                                    <span aria-hidden="true">›</span>
                                }
                                <button type="button" (click)="goTo(crumb)">
                                    {{ stops().get(crumb)?.title }}
                                </button>
                            }
                        </div>
                        <h2>{{ stop.title }}</h2>
                    }
                    @if (stop.summary) {
                        <p class="summary">{{ stop.summary }}</p>
                    }
                    @if ($first && oak().next; as next) {
                        <p>
                            <a [href]="classLink(next.openClass)">{{
                                next.openClass.title
                            }}</a>
                            is open and teaches {{ next.unit }}, which
                            {{ oak().name }} is ready for.
                        </p>
                    }
                    @if (stop.inside.length) {
                        <ul class="inside">
                            @for (id of stop.inside; track id) {
                                @if (stops().get(id); as inside) {
                                    <li [class]="pathClass(inside)">
                                        <button
                                            type="button"
                                            (click)="goTo(id)"
                                        >
                                            <span>
                                                <b>{{ inside.title }}</b>
                                                <small>{{
                                                    inside.note ??
                                                        inside.summary
                                                }}</small>
                                            </span>
                                            <span
                                                class="dots"
                                                aria-hidden="true"
                                            >
                                                @for (
                                                    unit of inside.units;
                                                    track unit.id
                                                ) {
                                                    <i [class]="unit.state"></i>
                                                }
                                            </span>
                                        </button>
                                    </li>
                                }
                            }
                        </ul>
                    }
                    @if (stop.units.length) {
                        <ul class="units">
                            @for (unit of stop.units; track unit.id) {
                                <li>
                                    <svg
                                        viewBox="-20 -20 40 40"
                                        width="52"
                                        height="52"
                                        aria-hidden="true"
                                    >
                                        <circle
                                            r="18"
                                            stroke="#0f1a0a"
                                            stroke-width="2.3"
                                            [attr.fill]="
                                                symbolTint(stop.path, unit)
                                            "
                                        />
                                        <path
                                            transform="scale(.973) translate(-12 -12)"
                                            fill="none"
                                            stroke="#14290a"
                                            stroke-width="2.3"
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            [attr.d]="symbolPath(unit.id)"
                                        />
                                    </svg>
                                    <div>
                                        <b>{{ unit.title }}</b>
                                        @if (unit.lead) {
                                            <p>{{ unit.lead }}</p>
                                        }
                                        @switch (unit.state) {
                                            @case ('learned') {
                                                <p class="learned-note">
                                                    Learned
                                                </p>
                                            }
                                            @case ('open') {
                                                <a
                                                    class="open-class"
                                                    [href]="
                                                        classLink(
                                                            unit.openClass!
                                                        )
                                                    "
                                                    >Open now in
                                                    {{
                                                        unit.openClass!.title
                                                    }}</a
                                                >
                                            }
                                            @case ('ready') {
                                                <p class="summary">
                                                    Ready to learn
                                                </p>
                                            }
                                            @case ('later') {
                                                <p class="summary">
                                                    After
                                                    {{ list(unit.after) }}
                                                </p>
                                            }
                                        }
                                    </div>
                                </li>
                            }
                        </ul>
                    }
                </section>
            }
        </div>
    `,
})
export class StudentOakComponent {
    readonly oak = input.required<StudentOak>();

    private readonly view = viewChild.required<ElementRef<HTMLElement>>('view');
    private readonly camera =
        viewChild.required<ElementRef<HTMLElement>>('camera');
    private readonly stopElements =
        viewChildren<ElementRef<HTMLElement>>('stopElement');

    protected readonly picture = computed(() => drawStudentOak(this.oak()));
    protected readonly image = signal('');

    protected readonly stops = computed(
        () => new Map(this.oak().stops.map((stop) => [stop.id, stop]))
    );

    /** The stop the view has settled on, if it isn't on its way to another. */
    private readonly settledAt = signal<string | undefined>(undefined);

    /** What can be tapped in the picture from here. */
    protected readonly targets = computed(() => {
        const { targets } = this.picture();
        return (this.stops().get(this.settledAt() ?? '')?.inside ?? []).flatMap(
            (id) => {
                const stop = this.stops().get(id);
                return stop && targets[id] ? [{ stop, box: targets[id] }] : [];
            }
        );
    });

    protected readonly symbolPath = symbolPath;
    protected readonly symbolTint = symbolTint;

    private readonly wide = matchMedia('(min-width: 900px)');
    private readonly stillness = matchMedia('(prefers-reduced-motion: reduce)');
    private shot?: Shot;
    private frame = 0;
    private isTraveling = false;

    constructor() {
        effect((onCleanup) => {
            const url = URL.createObjectURL(
                new Blob([this.picture().svg], { type: 'image/svg+xml' })
            );
            this.image.set(url);
            onCleanup(() => URL.revokeObjectURL(url));
        });

        const destroyRef = inject(DestroyRef);
        afterNextRender(() => {
            const follow = () => this.follow();
            const interrupt = () => this.interrupt();
            addEventListener('scroll', follow, { passive: true });
            addEventListener('wheel', interrupt, { passive: true });
            addEventListener('touchmove', interrupt, { passive: true });
            const resize = new ResizeObserver(follow);
            resize.observe(this.view().nativeElement);
            destroyRef.onDestroy(() => {
                removeEventListener('scroll', follow);
                removeEventListener('wheel', interrupt);
                removeEventListener('touchmove', interrupt);
                resize.disconnect();
                cancelAnimationFrame(this.frame);
            });
        });
    }

    protected pathClass({ path }: OakStop): string {
        return path?.toLowerCase() ?? '';
    }

    /** The class page adds the title to its address by itself. */
    protected classLink({ semesterId, id }: SemesterClass): string {
        return `/our-classes/${encodeURIComponent(semesterId)}/${encodeURIComponent(id)}`;
    }

    protected list(names: Array<string>): string {
        return new Intl.ListFormat('en').format(names);
    }

    /** The words change at once, and the view walks over. */
    protected goTo(id: string) {
        const index = this.oak().stops.findIndex((stop) => stop.id === id);
        const element = this.stopElements()[index]?.nativeElement;
        if (!element) return;

        const from = this.shot;
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.isTraveling = true;
        element.scrollIntoView({ behavior: 'instant', block: 'start' });
        element.focus({ preventScroll: true });
        const { shot: to, settledAt } = this.read();
        if (!from || this.stillness.matches) {
            this.arrive(to, settledAt);
            return;
        }

        this.settledAt.set(undefined);
        const started = performance.now();
        const step = (now: number) => {
            const t = (now - started) / TRIP_MS;
            if (t >= 1) {
                this.arrive(to, settledAt);
                return;
            }
            this.show(
                between(from, to, ease(t), this.size(), this.picture().ground)
            );
            this.frame = requestAnimationFrame(step);
        };
        this.frame = requestAnimationFrame(step);
    }

    private arrive(shot: Shot, settledAt: string | undefined) {
        this.isTraveling = false;
        this.frame = 0;
        this.show(shot);
        this.settledAt.set(settledAt);
    }

    private follow() {
        if (this.isTraveling || this.frame) return;
        this.frame = requestAnimationFrame(() => {
            const { shot, settledAt } = this.read();
            this.arrive(shot, settledAt);
        });
    }

    private interrupt() {
        if (!this.isTraveling) return;
        cancelAnimationFrame(this.frame);
        this.frame = 0;
        this.isTraveling = false;
        this.follow();
    }

    private size() {
        const { top, width, height } =
            this.view().nativeElement.getBoundingClientRect();
        // Before the page is scrolled, the header pushes some of it off screen.
        return { width, height: Math.min(height, innerHeight - top) };
    }

    /** Where the view belongs for what's being read. */
    private read(): { shot: Shot; settledAt: string | undefined } {
        const { stops } = this.oak();
        const { views, ground } = this.picture();
        const stacked = !this.wide.matches;
        const view = this.size();
        const place = whereReading(
            this.stopElements().map(({ nativeElement }) =>
                nativeElement.getBoundingClientRect()
            ),
            { start: stacked ? view.height : 0, end: innerHeight, stacked }
        );
        const t = this.stillness.matches
            ? Math.round(Math.max(0, Math.min(1, place.t)))
            : ease(place.t);
        const shotAt = (index: number) =>
            shotOf(views[stops[index].id] ?? views[stops[0].id], view, {
                ground,
                maxZoom: stacked ? 1 : 1.6,
                spare: stops[index].inside.length ? TAGS_HEIGHT : 0,
            });
        return {
            shot: between(
                shotAt(place.from),
                shotAt(place.to),
                t,
                view,
                ground
            ),
            settledAt:
                t < 0.08
                    ? stops[place.from].id
                    : t > 0.92
                      ? stops[place.to].id
                      : undefined,
        };
    }

    private show(shot: Shot) {
        this.shot = shot;
        const { width, height } = this.size();
        const { style } = this.camera().nativeElement;
        style.setProperty('--zoom', String(shot.zoom));
        style.transform = `translate(${width / 2 - shot.x * shot.zoom}px, ${height / 2 - shot.y * shot.zoom}px) scale(${shot.zoom})`;
    }
}
