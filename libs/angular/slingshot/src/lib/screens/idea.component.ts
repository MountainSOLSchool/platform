import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ideaOf, pictureOf } from '../content/ideas';
import { PHOTOS } from '../content/idea-photos';
import { neighborsOf } from '../content/neighbors';
import { topicOf } from '../content/topics';
import { injectChooseIdea } from '../state/choose-idea';
import { injectParam, injectProjectIfAny } from '../state/route-state';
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
                    <img alt="" [src]="picture()" />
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
                    @if (photo(); as photo) {
                        <a
                            class="source"
                            target="_blank"
                            rel="noopener"
                            [href]="photo.url"
                            >Photo: {{ photo.by }}</a
                        >
                    }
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
            color: var(--dark);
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
        .source + .source {
            margin-top: -10px;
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
    private readonly choose = injectChooseIdea();
    protected readonly project = injectProjectIfAny();
    private readonly ideaId = injectParam('ideaId');

    protected readonly idea = computed(() => ideaOf(this.ideaId()));
    protected readonly topic = computed(() =>
        topicOf(this.idea()?.topic ?? 'nature')
    );
    protected readonly neighbors = computed(() => neighborsOf(this.ideaId()));
    protected readonly picture = computed(() => {
        const idea = this.idea();
        return idea ? pictureOf(idea) : '';
    });

    protected readonly photo = computed(() => PHOTOS[this.ideaId()]);

    protected pick(): void {
        void this.choose(this.ideaId());
    }
}
