import { Component, computed, input } from '@angular/core';
import { STORYBOARDS } from '../../content/storyboards';
import type { VideoLayout } from '../../model';
import { StoryFrameComponent } from './story-frame.component';

/** A layout as a row of small drawings, over a bar with each scene's length. */
@Component({
    selector: 'sol-storyboard',
    imports: [StoryFrameComponent],
    host: { 'aria-hidden': 'true' },
    template: `
        <div>
            @for (frame of frames(); track $index) {
                <sol-story-frame [figures]="frame" />
            }
        </div>
        <div class="bar">
            @for (scene of layout().scenes; track $index) {
                <i [style.flex-grow]="scene.seconds"></i>
            }
        </div>
    `,
    styles: `
        :host {
            display: grid;
            gap: 6px;
        }
        div {
            display: flex;
            gap: 4px;
        }
        sol-story-frame {
            flex: 1 1 0;
            width: 0;
            height: 84px;
        }
        .bar {
            height: 10px;
        }
        i {
            flex: 1 1 0;
            border-radius: 4px;
            background: var(--blue);
        }
        i:nth-child(even) {
            background: var(--sun);
        }
    `,
})
export class StoryboardComponent {
    readonly layout = input.required<VideoLayout>();

    protected readonly frames = computed(
        () => STORYBOARDS[this.layout().id] ?? []
    );
}
