import { Component, computed, inject, input } from '@angular/core';
import { MAX_SECONDS, type Project } from '../../model';
import { totalSeconds } from '../../movie';
import { Notices } from '../../state/notices';
import { MIN_SCENE_SECONDS, voiceWarning } from '../../state/project';
import { SlingshotStore } from '../../state/slingshot-store';
import { IconComponent } from './icon.component';

/** Makes a scene longer or shorter, one second at a time. */
@Component({
    selector: 'sol-scene-length',
    imports: [IconComponent],
    host: { role: 'group', 'aria-label': 'Scene length' },
    template: `
        <button
            type="button"
            class="round"
            aria-label="One second shorter"
            [disabled]="scene().seconds <= minSeconds"
            (click)="change(-1)"
        >
            <sol-icon name="minus" />
        </button>
        <b aria-live="polite"
            >{{ scene().seconds }}<span aria-hidden="true">s</span
            ><span class="unseen"> seconds</span></b
        >
        <button
            type="button"
            class="round"
            aria-label="One second longer"
            (click)="change(1)"
        >
            <sol-icon name="plus" />
        </button>
    `,
    styles: `
        :host {
            display: flex;
            flex: none;
            align-items: center;
            gap: 6px;
        }
        b {
            min-width: 46px;
            font-size: 22px;
            font-weight: 900;
            text-align: center;
        }
        .round:disabled {
            color: #7d95a2;
            cursor: default;
        }
    `,
})
export class SceneLengthComponent {
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);

    readonly project = input.required<Project>();
    readonly index = input.required<number>();

    protected readonly scene = computed(
        () => this.project().scenes[this.index()]
    );
    protected readonly minSeconds = MIN_SCENE_SECONDS;

    protected change(by: number): void {
        if (by > 0 && totalSeconds(this.project()) >= MAX_SECONDS) {
            this.notices.show(
                'Your video is already a minute long, which is the limit. Make another scene shorter first.'
            );
            return;
        }
        this.set(this.scene().seconds + by);
    }

    set(seconds: number): void {
        const { id } = this.project();
        const { seconds: before } = this.scene();
        this.store.setSeconds(id, this.index(), seconds);
        // The inputs only follow once Angular has been around.
        const after = this.store.find(id)?.scenes[this.index()];
        const warning = after && seconds < before && voiceWarning(after);
        if (warning) this.notices.show(warning);
    }
}
