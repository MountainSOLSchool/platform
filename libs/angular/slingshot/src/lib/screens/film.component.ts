import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CARD_SECONDS } from '../model';
import { ClipPictures } from '../state/clip-pictures';
import { nextStage, stageLink } from '../state/project';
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
            <h1>{{ left() ? left() + ' to film' : 'All filmed.' }}</h1>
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
                        <span>{{ scene.about }}</span>
                    </span>
                </a>
            }
            <small
                >The last {{ cardSeconds }} seconds are the Mountain SOL card.
                We add it for you.</small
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
            border-radius: 28px;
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
            border: 3px dashed #7a7467;
            background: none;
            color: var(--gold);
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
            color: #fff;
            font-size: 22px;
            font-weight: 900;
            letter-spacing: -0.03em;
            line-height: 1;
        }
        .seconds {
            color: var(--gold);
            font-weight: 900;
        }
    `,
})
export class FilmComponent {
    private readonly pictures = inject(ClipPictures);

    protected readonly project = injectProject();
    protected readonly cardSeconds = CARD_SECONDS;
    protected readonly scenes = computed(() =>
        this.project().scenes.map(({ name, seconds, clip, say, hint }) => ({
            name,
            seconds,
            isFilmed: !!clip,
            picture: cssUrl(this.pictures.of(clip)),
            about: (clip && say) || hint,
        }))
    );
    protected readonly left = computed(
        () => this.scenes().filter((scene) => !scene.isFilmed).length
    );
    protected readonly next = computed(() => {
        const project = this.project();
        const index = project.scenes.findIndex((scene) => !scene.clip);
        if (index >= 0) {
            return {
                label: `Film “${project.scenes[index].name}”`,
                path: ['/slingshot', project.id, 'film', `${index + 1}`],
            };
        }
        const stage = Math.max(3, nextStage(project));
        const link = stageLink(project, stage);
        return {
            label: stage === 3 ? 'Record my voice' : 'Put it together',
            path: 'path' in link ? link.path : [],
        };
    });
}
