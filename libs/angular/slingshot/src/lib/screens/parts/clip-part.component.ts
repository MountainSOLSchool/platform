import { Component, computed, inject, input, output } from '@angular/core';
import type { Project, VideoClip } from '../../model';
import { clipFit, MIN_SCENE_SECONDS } from '../../state/project';
import { SlingshotStore } from '../../state/slingshot-store';
import { injectFocus } from './focus';
import { IconComponent } from './icon.component';
import { MoviePlayerComponent } from './movie-player.component';
import { SceneLengthComponent } from './scene-length.component';
import { TrimStripComponent } from './trim-strip.component';

/** Which seconds of a clip its scene shows. */
@Component({
    selector: 'sol-clip-part',
    imports: [
        IconComponent,
        MoviePlayerComponent,
        SceneLengthComponent,
        TrimStripComponent,
    ],
    styleUrl: 'clip-step.css',
    template: `
        <div class="scroll">
            <div class="line top beside">
                <sol-movie-player
                    #player
                    [project]="project()"
                    [scene]="index()"
                    [hasButton]="false"
                />
                <div>
                    <h1 tabindex="-1">
                        <small
                            >Scene {{ index() + 1
                            }}{{ isNew() ? ', step 1 of 2' : '' }}</small
                        >
                        {{ titles[fit()] }}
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
            @switch (fit()) {
                @case ('longer') {
                    <p>Drag the box to the part you want.</p>
                    <sol-trim-strip
                        [clip]="clip()"
                        [seconds]="scene().seconds"
                        (moved)="player.showStart($event)"
                        (chosen)="setStart($event)"
                    />
                }
                @case ('shorter') {
                    <p>
                        The clip is {{ clip().duration.toFixed(1) }} seconds
                        long. After that, its last picture stays until the scene
                        ends.
                    </p>
                    @if (fitting() < scene().seconds) {
                        <button
                            type="button"
                            class="pill wide"
                            (click)="length.set(fitting()); focus('h1')"
                        >
                            Make the scene {{ fitting() }} seconds
                        </button>
                    }
                }
                @default {
                    <p>The clip and the scene are the same length.</p>
                }
            }
            <div class="line spread">
                <b>Scene length</b>
                <sol-scene-length
                    #length
                    [project]="project()"
                    [index]="index()"
                />
            </div>
        </div>
        <div class="foot">
            <button type="button" class="go" (click)="done.emit()">
                {{ isNew() ? 'Next' : 'Done' }}
            </button>
            @if (isNew()) {
                <button type="button" class="alt" (click)="another.emit()">
                    Choose a different clip
                </button>
            }
        </div>
    `,
})
export class ClipPartComponent {
    protected readonly focus = injectFocus();
    private readonly store = inject(SlingshotStore);

    readonly project = input.required<Project>();
    readonly index = input.required<number>();
    readonly clip = input.required<VideoClip>();
    /** On the way to the next step, not a change made later. */
    readonly isNew = input.required<boolean>();
    readonly done = output();
    readonly another = output();

    protected readonly scene = computed(
        () => this.project().scenes[this.index()]
    );
    protected readonly fit = computed(() =>
        clipFit(this.clip(), this.scene().seconds)
    );
    protected readonly titles = {
        longer: 'Choose the part to use',
        shorter: 'Your clip is shorter than the scene',
        same: 'Your whole clip is used',
    };
    protected readonly fitting = computed(() =>
        Math.max(MIN_SCENE_SECONDS, Math.round(this.clip().duration))
    );

    protected setStart(start: number): void {
        this.store.setStart(this.project().id, this.index(), start);
    }
}
