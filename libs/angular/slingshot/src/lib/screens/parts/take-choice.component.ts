import {
    Component,
    computed,
    inject,
    input,
    output,
    viewChildren,
} from '@angular/core';
import type { Project } from '../../model';
import { Recordings } from '../../state/recordings';
import { SlingshotStore, type Take } from '../../state/slingshot-store';
import { MoviePlayerComponent } from './movie-player.component';

/** The old and the new recording of a scene, to play before one is deleted. */
@Component({
    selector: 'sol-take-choice',
    imports: [MoviePlayerComponent],
    template: `
        <div class="scroll">
            <h1 tabindex="-1">Which recording do you want to keep?</h1>
            @if (take().wasCutShort) {
                <p role="status">
                    <b>The new recording stopped early.</b> Play it to check
                    that everything is there.
                </p>
            } @else {
                <p>Play both, then choose one. The other one is deleted.</p>
            }
            <div class="both">
                <figure>
                    <figcaption>New</figcaption>
                    <sol-movie-player
                        name="New one"
                        [project]="withNew()"
                        [scene]="index()"
                        (started)="stopOther(0)"
                    />
                </figure>
                <figure>
                    <figcaption>Old</figcaption>
                    <sol-movie-player
                        name="Old one"
                        [project]="project()"
                        [scene]="index()"
                        (started)="stopOther(1)"
                    />
                </figure>
            </div>
        </div>
        <div class="foot">
            <button type="button" class="go" (click)="useNew()">
                Use the new one
            </button>
            <button type="button" class="alt" (click)="keepOld()">
                Keep the old one
            </button>
        </div>
    `,
    styles: `
        :host {
            display: flex;
            flex: 1;
            flex-direction: column;
            min-height: 0;
        }
        .both {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
        }
        figure {
            display: grid;
            gap: 8px;
            margin: 0;
        }
        figcaption {
            font-size: 20px;
            font-weight: 900;
            text-align: center;
        }
        sol-movie-player {
            width: min(100%, 22vh);
            height: auto;
            border-radius: 24px;
        }
    `,
})
export class TakeChoiceComponent {
    private readonly store = inject(SlingshotStore);
    private readonly recordings = inject(Recordings);
    private readonly players = viewChildren(MoviePlayerComponent);

    readonly project = input.required<Project>();
    readonly index = input.required<number>();
    readonly take = input.required<Take>();
    readonly chosen = output();

    /** The project as it would be with the new recording. */
    protected readonly withNew = computed<Project>(() => {
        const { clip, voice } = this.take();
        const project = this.project();
        return {
            ...project,
            scenes: project.scenes.map((scene, k) => {
                if (k !== this.index()) return scene;
                if (voice) return { ...scene, voice, live: false };
                return {
                    ...scene,
                    clip,
                    live: scene.live && clip?.kind === 'video',
                    isClipMuted: false,
                };
            }),
        };
    });

    protected stopOther(playing: number): void {
        this.players()[1 - playing]?.stop();
    }

    protected useNew(): void {
        this.recordings.accept(this.take());
        this.chosen.emit();
    }

    protected keepOld(): void {
        this.store.decline(this.take());
        this.chosen.emit();
    }
}
