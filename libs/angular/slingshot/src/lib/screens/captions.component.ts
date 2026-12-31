import {
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
    CAPTION_FONTS,
    DEFAULT_CAPTION_STYLE,
    MAX_TILT,
} from '../content/caption-fonts';
import type { CaptionStyle, Project } from '../model';
import { captionsFor } from '../movie/captions';
import { sceneStart } from '../movie/time';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { CaptionPreviewComponent } from './parts/caption-preview.component';
import { LineUpComponent } from './parts/line-up.component';
import { StageBarComponent } from './parts/stage-bar.component';

const PLACES = [
    { name: 'Top', y: 0.2 },
    { name: 'Middle', y: 0.5 },
    { name: 'Bottom', y: DEFAULT_CAPTION_STYLE.y },
];
/** How many degrees from straight a finger is pulled back to it. */
const PULL = 2;

/** Where each caption is halfway through, in seconds of the video. */
export function captionMoments(project: Project): number[] {
    return project.scenes.flatMap((scene, index) =>
        captionsFor(scene).map(
            ({ start, end }) => sceneStart(project, index) + (start + end) / 2
        )
    );
}

function withSampleWords(project: Project): Project {
    return {
        ...project,
        scenes: project.scenes.map((scene, k) =>
            k ? scene : { ...scene, say: 'Your words show here' }
        ),
    };
}

@Component({
    selector: 'sol-slingshot-captions',
    imports: [
        CaptionPreviewComponent,
        LineUpComponent,
        RouterLink,
        StageBarComponent,
    ],
    styleUrl: 'captions.component.css',
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="4"
            [back]="['/slingshot', project().id, 'finish']"
        />
        <div class="scroll">
            <h1>Captions</h1>
            <label class="check">
                <input
                    #isOn
                    type="checkbox"
                    [checked]="project().captions"
                    (change)="show(isOn.checked)"
                />
                <span>Show my words on the video</span>
            </label>
            @if (project().captions) {
                <div class="look">
                    <sol-caption-preview
                        [project]="shown()"
                        [time]="time()"
                        (moved)="change($event)"
                        (settled)="save()"
                    />
                    <div class="places" role="group" aria-label="Position">
                        <p>Drag the caption, or pick a place.</p>
                        @for (place of places; track place.name) {
                            <button
                                type="button"
                                class="choice"
                                [attr.aria-pressed]="
                                    style().x === 0.5 && style().y === place.y
                                "
                                (click)="choose({ x: 0.5, y: place.y })"
                            >
                                {{ place.name }}
                            </button>
                        }
                        @if (moments().length > 1) {
                            <button
                                type="button"
                                class="next"
                                (click)="turn.set(turn() + 1)"
                            >
                                Next caption
                            </button>
                        }
                    </div>
                </div>
                <section>
                    <h2 id="font">Font</h2>
                    <div class="fonts" role="group" aria-labelledby="font">
                        @for (font of fonts; track font.id) {
                            <button
                                type="button"
                                class="choice"
                                [style.font-family]="font.css"
                                [style.font-weight]="font.weight"
                                [style.font-size.px]="16 * font.scale"
                                [attr.aria-pressed]="style().font === font.id"
                                (click)="choose({ font: font.id })"
                            >
                                {{ font.name }}
                            </button>
                        }
                    </div>
                </section>
                <section>
                    <h2 id="tilt" class="line spread">
                        Tilt <span aria-hidden="true">{{ style().tilt }}°</span>
                    </h2>
                    <div class="tilt">
                        <input
                            #tilt
                            type="range"
                            step="1"
                            aria-labelledby="tilt"
                            [min]="-maxTilt"
                            [max]="maxTilt"
                            [value]="style().tilt"
                            [attr.aria-valuetext]="spokenTilt()"
                            (pointerdown)="isSliding = true"
                            (pointerup)="isSliding = false"
                            (pointercancel)="isSliding = false"
                            (input)="slide(tilt)"
                            (change)="save()"
                        />
                    </div>
                </section>
                @if (!isStandard()) {
                    <button type="button" class="alt" (click)="reset()">
                        Go back to the standard look
                    </button>
                }
                <sol-line-up [project]="project()" />
            }
        </div>
        <div class="foot">
            <a class="go" [routerLink]="['/slingshot', project().id, 'finish']"
                >Done</a
            >
        </div>
    `,
})
export class CaptionsComponent {
    private readonly store = inject(SlingshotStore);

    protected readonly project = injectProject();
    protected readonly fonts = CAPTION_FONTS.map((font) => ({
        ...font,
        css: `"${font.family}", Archivo`,
    }));
    protected readonly places = PLACES;
    protected readonly maxTilt = MAX_TILT;

    /** Ahead of the saved one while a finger is still moving. */
    protected readonly style = linkedSignal(
        () => this.project().captionStyle ?? DEFAULT_CAPTION_STYLE
    );
    protected readonly isStandard = computed(() => {
        const { font, x, y, tilt } = this.style();
        const standard = DEFAULT_CAPTION_STYLE;
        return (
            font === standard.font &&
            x === standard.x &&
            y === standard.y &&
            tilt === standard.tilt
        );
    });
    protected readonly spokenTilt = computed(() => {
        const { tilt } = this.style();
        if (!tilt) return 'Straight';
        const degrees = Math.abs(tilt) === 1 ? 'degree' : 'degrees';
        return `${Math.abs(tilt)} ${degrees} to the ${tilt > 0 ? 'right' : 'left'}`;
    });

    protected readonly moments = computed(() => captionMoments(this.project()));
    protected readonly turn = signal(0);
    /** What the preview draws. Its words are made up until there are some. */
    private readonly example = computed(() =>
        this.moments().length ? this.project() : withSampleWords(this.project())
    );
    protected readonly shown = computed(() => ({
        ...this.example(),
        captionStyle: this.style(),
    }));
    protected readonly time = computed(() => {
        const moments = captionMoments(this.example());
        return moments[this.turn() % moments.length] ?? 0;
    });

    protected isSliding = false;

    protected show(captions: boolean): void {
        this.store.showCaptions(this.project().id, captions);
    }

    protected change(changes: Partial<CaptionStyle>): void {
        this.style.update((style) => ({ ...style, ...changes }));
    }

    protected choose(changes: Partial<CaptionStyle>): void {
        this.change(changes);
        this.save();
    }

    protected save(): void {
        this.store.styleCaptions(this.project().id, this.style());
    }

    protected reset(): void {
        this.choose(DEFAULT_CAPTION_STYLE);
    }

    protected slide(slider: HTMLInputElement): void {
        const wanted = slider.valueAsNumber;
        // Arrow keys move by one degree, so they must be able to leave 0.
        const tilt = this.isSliding && Math.abs(wanted) <= PULL ? 0 : wanted;
        slider.valueAsNumber = tilt;
        this.change({ tilt });
    }
}
