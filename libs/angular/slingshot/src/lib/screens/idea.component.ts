import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { drawingOf, ideaOf } from '../content/ideas';
import { neighborsOf } from '../content/neighbors';
import { topicOf } from '../content/topics';
import { stageLink } from '../state/project';
import { injectParam, injectProjectIfAny } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { IconComponent } from './parts/icon.component';
import { LearningVideoComponent } from './parts/learning-video.component';
import { NeighborsComponent } from './parts/neighbors.component';

@Component({
    selector: 'sol-slingshot-idea',
    imports: [
        IconComponent,
        LearningVideoComponent,
        NeighborsComponent,
        RouterLink,
    ],
    template: `
        @if (idea(); as idea) {
            <div class="scroll">
                <section class="big" [style.background]="topic().color">
                    <img alt="" [src]="drawing()" />
                    <a class="round" routerLink=".." aria-label="All topics">
                        <sol-icon name="back" />
                    </a>
                    <p class="topic">{{ topic().name }}</p>
                    <h1>{{ idea.name }}</h1>
                    <p>
                        <b>{{ idea.fact }}</b>
                    </p>
                    <a
                        class="source"
                        target="_blank"
                        rel="noopener"
                        [href]="idea.source.url"
                        >Source: {{ idea.source.name }}</a
                    >
                </section>
                <section>
                    <h2>Why this is on our list</h2>
                    <sol-neighbors [neighbors]="neighbors()" />
                </section>
                <section>
                    <h2>Look for it where you live</h2>
                    <ul>
                        @for (question of idea.look; track question) {
                            <li>{{ question }}</li>
                        }
                    </ul>
                </section>
                <section>
                    <h2>What people can do about it</h2>
                    <ul>
                        @for (fix of idea.fixes; track fix) {
                            <li>{{ fix }}</li>
                        }
                    </ul>
                </section>
                <section>
                    <h2>Videos to learn more</h2>
                    @for (video of idea.videos; track video.youtubeId) {
                        <sol-learning-video
                            [video]="video"
                            [color]="topic().color"
                        />
                    }
                </section>
            </div>
            <div class="foot">
                <button type="button" class="go" (click)="pick()">
                    {{
                        project()
                            ? 'Choose this topic'
                            : 'Make a video about this'
                    }}
                </button>
                <a class="alt" routerLink="..">Back to all topics</a>
            </div>
        }
    `,
    styles: `
        .big {
            position: relative;
            display: grid;
            gap: 10px;
            margin: -20px -20px 0;
            padding: 0 20px 14px;
            border-radius: 0 0 28px 28px;
            overflow: hidden;
            color: var(--ink);
        }
        img {
            display: block;
            width: calc(100% + 40px);
            aspect-ratio: 3 / 2;
            margin: 0 -20px 8px;
            object-fit: cover;
        }
        .round {
            position: absolute;
            top: 14px;
            left: 16px;
            background: var(--blue);
            color: #fff;
        }
        .topic {
            font-size: 14px;
            font-weight: 700;
        }
        .source {
            display: inline-grid;
            align-items: center;
            justify-self: start;
            min-height: 44px;
            font-size: 14px;
            font-weight: 600;
        }
        section {
            display: grid;
            gap: 14px;
        }
        h2 {
            --size: 24px;
        }
        ul {
            display: grid;
            gap: 10px;
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            position: relative;
            padding-left: 22px;
        }
        li::before {
            content: '';
            position: absolute;
            top: 0.45em;
            left: 0;
            width: 10px;
            height: 10px;
            border-radius: 50%;
            background: var(--blue);
        }
    `,
})
export class IdeaComponent {
    private readonly router = inject(Router);
    private readonly store = inject(SlingshotStore);
    protected readonly project = injectProjectIfAny();
    private readonly ideaId = injectParam('ideaId');

    protected readonly idea = computed(() => ideaOf(this.ideaId()));
    protected readonly topic = computed(() =>
        topicOf(this.idea()?.topic ?? 'nature')
    );
    protected readonly neighbors = computed(() => neighborsOf(this.ideaId()));
    protected readonly drawing = computed(() => {
        const idea = this.idea();
        return idea ? drawingOf(idea) : '';
    });

    protected async pick(): Promise<void> {
        await this.store.ready;
        const { id } = this.project() ?? this.store.start();
        this.store.chooseIdea(id, this.ideaId());
        const project = this.store.find(id);
        const link = project && stageLink(project, 1);
        if (link && 'path' in link) await this.router.navigate(link.path);
    }
}
