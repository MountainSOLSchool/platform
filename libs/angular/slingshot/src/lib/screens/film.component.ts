import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CARD_SECONDS } from '../model';
import { ClipPictures } from '../state/clip-pictures';
import {
    clipFit,
    needsReview,
    nextStage,
    nextToFilm,
    stageLink,
} from '../state/project';
import { Recordings } from '../state/recordings';
import { injectProject } from '../state/route-state';
import { IconComponent } from './parts/icon.component';
import { cssUrl, MinuteBarComponent } from './parts/minute-bar.component';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-film',
    imports: [IconComponent, MinuteBarComponent, RouterLink, StageBarComponent],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="2"
            [back]="['/slingshot', project().id]"
        />
        <div class="scroll">
            <h1>Film your scenes</h1>
            <p>
                @if (left()) {
                    You have filmed {{ scenes().length - left() }} of
                    {{ scenes().length }}. Tap a scene to see a suggested shot.
                } @else if (hasUnfinished()) {
                    You have filmed every scene. Finish the choices for the
                    marked ones.
                } @else {
                    You have filmed every scene. Tap one if you want to change
                    it.
                }
            </p>
            <sol-minute-bar [project]="project()" />
            @for (scene of scenes(); track $index) {
                <a class="scene" [routerLink]="[$index + 1]">
                    <span
                        class="picture"
                        [class.is-empty]="!scene.isFilmed"
                        [style.background-image]="scene.picture"
                    >
                        @if (!scene.isFilmed) {
                            <sol-icon name="plus" />
                        }
                    </span>
                    <span class="words">
                        <span class="line spread">
                            <b>{{ scene.name }}</b>
                            <span class="seconds">{{ scene.seconds }}s</span>
                        </span>
                        @if (scene.needsReview) {
                            <span class="todo">{{ scene.todo }}</span>
                        } @else {
                            <span>{{ scene.about }}</span>
                        }
                    </span>
                </a>
            }
            <small
                >Videos made here end with a {{ cardSeconds }}-second Mountain
                SOL credit, which is already counted in your minute.</small
            >
        </div>
        <div class="foot">
            <a class="go" [routerLink]="next().path">{{ next().label }}</a>
        </div>
    `,
    styles: `
        .scene {
            display: flex;
            gap: 14px;
            padding: 12px;
            border-radius: 20px;
            background: var(--panel);
            text-decoration: none;
        }
        .picture {
            display: grid;
            flex: none;
            place-items: center;
            width: 88px;
            height: 128px;
            border-radius: 18px;
            background: var(--panel-2) center / cover;
        }
        .is-empty {
            border: 3px dashed #7d95a2;
            background: none;
            color: var(--accent);
        }
        .words {
            display: grid;
            flex: 1;
            align-content: center;
            gap: 6px;
            color: var(--muted);
            font-size: 16px;
            line-height: 1.3;
        }
        b {
            color: var(--ink);
            font-size: 22px;
            font-weight: 900;
            letter-spacing: -0.03em;
            line-height: 1;
        }
        .todo {
            justify-self: start;
            padding: 6px 10px;
            border-radius: 10px;
            background: #fdf0cc;
            color: var(--dark);
            font-size: 15px;
            font-weight: 700;
        }
        .seconds {
            color: var(--accent);
            font-weight: 900;
        }
    `,
})
export class FilmComponent {
    private readonly pictures = inject(ClipPictures);
    private readonly recordings = inject(Recordings);

    protected readonly project = injectProject();
    protected readonly cardSeconds = CARD_SECONDS;
    protected readonly scenes = computed(() =>
        this.project().scenes.map(({ name, seconds, clip, say, hint }) => ({
            name,
            seconds,
            isFilmed: !!clip,
            needsReview: needsReview(clip),
            todo:
                clip?.kind === 'video' &&
                clipFit(clip, seconds) !== 'same' &&
                !this.recordings.isPartChosen(clip)
                    ? 'Still to do: choose the part to use and what people hear'
                    : 'Still to do: choose what people hear',
            picture: cssUrl(this.pictures.of(clip)),
            about: (clip && say) || hint,
        }))
    );
    protected readonly left = computed(
        () => this.scenes().filter((scene) => !scene.isFilmed).length
    );
    protected readonly hasUnfinished = computed(() =>
        this.scenes().some((scene) => scene.needsReview)
    );
    protected readonly next = computed(() => {
        const project = this.project();
        const index = nextToFilm(project);
        if (index >= 0) {
            const { name, clip } = project.scenes[index];
            return {
                label: `${clip ? 'Finish' : 'Film'} scene ${index + 1}: ${name}`,
                path: ['/slingshot', project.id, 'film', `${index + 1}`],
            };
        }
        const stage = Math.max(3, nextStage(project));
        const link = stageLink(project, stage);
        return {
            label:
                stage === 3 ? 'Next: record my voice' : 'Next: finish my video',
            path: 'path' in link ? link.path : [],
        };
    });
}
