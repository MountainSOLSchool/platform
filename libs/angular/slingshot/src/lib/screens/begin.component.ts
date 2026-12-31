import { Component, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ideaOf } from '../content/ideas';
import { neighborsOf } from '../content/neighbors';
import { FIRST_STEPS } from '../content/storyboards';
import { topicOf } from '../content/topics';
import { injectProject } from '../state/route-state';
import { LearningVideoComponent } from './parts/learning-video.component';
import { NeighborsComponent } from './parts/neighbors.component';
import { StageBarComponent } from './parts/stage-bar.component';
import { StoryFrameComponent } from './parts/story-frame.component';

const STEPS = [
    {
        name: 'Learn about it',
        about: 'Watch a video, read about it, or ask someone who knows.',
        drawing: FIRST_STEPS.learn,
    },
    {
        name: 'Find it where you live',
        about: 'Think about your town and places you know, or go and look.',
        drawing: FIRST_STEPS.find,
    },
    {
        name: 'Make it your story',
        about: 'Answer four questions about it. Your answers become your script.',
        drawing: FIRST_STEPS.tell,
    },
];

const WHO_CARES = 'Who near you already cares about this?';

const OWN_TOPIC_LOOK = [
    'Where have you seen it?',
    'Who or what does it affect?',
];

/** Between choosing a topic and writing: what comes first, and why. */
@Component({
    selector: 'sol-slingshot-begin',
    imports: [
        LearningVideoComponent,
        NeighborsComponent,
        RouterLink,
        StageBarComponent,
        StoryFrameComponent,
    ],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="1"
            [back]="['/slingshot', project().id, 'ideas']"
        />
        <div class="scroll">
            <div>
                @if (idea(); as idea) {
                    <small>Your topic: {{ idea.name }}</small>
                }
                <h1>From a topic to your story</h1>
            </div>
            <p>
                Slingshot videos are about a problem in your own community. Here
                is how to get there from your topic.
            </p>
            <ol>
                @for (step of steps; track step.name) {
                    <li>
                        <sol-story-frame [figures]="step.drawing" />
                        <div>
                            <h2>{{ step.name }}</h2>
                            <p>{{ step.about }}</p>
                        </div>
                    </li>
                }
            </ol>
            <section>
                <h2>Start learning</h2>
                @if (idea(); as idea) {
                    <sol-learning-video
                        [video]="idea.videos[0]"
                        [color]="color()"
                    />
                    <a
                        class="alt"
                        [routerLink]="[
                            '/slingshot',
                            project().id,
                            'ideas',
                            idea.id,
                        ]"
                        >More about this topic</a
                    >
                } @else {
                    <p>
                        Look your topic up on a website you trust, like a state
                        agency or a university. A teacher or a neighbor may know
                        about it too.
                    </p>
                }
            </section>
            @if (neighbors().length) {
                <section>
                    <h2>People already on it</h2>
                    <p>
                        Read what they do. Is there someone like them where you
                        live? With a parent or teacher, ask if you can talk to
                        them.
                    </p>
                    <sol-neighbors [neighbors]="neighbors()" />
                </section>
            }
            <section>
                <h2>Questions to ask where you live</h2>
                <ul>
                    @for (question of look(); track question) {
                        <li>{{ question }}</li>
                    }
                </ul>
            </section>
        </div>
        <div class="foot">
            <a
                class="go"
                [routerLink]="['/slingshot', project().id, 'plan', '1']"
                >Go to the questions</a
            >
            <a class="alt" routerLink="/slingshot"
                >Save it and come back later</a
            >
        </div>
    `,
    styles: `
        small {
            display: block;
            margin-bottom: 6px;
        }
        h1 {
            --size: 34px;
        }
        h2 {
            --size: 23px;
            margin-bottom: 6px;
        }
        ol,
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        ol {
            display: grid;
            gap: 14px;
        }
        ol li {
            position: relative;
            display: grid;
            grid-template-columns: 64px 1fr;
            gap: 16px;
            align-items: center;
            line-height: 1.3;
            animation: arrive 0.5s both;
        }
        ol li:nth-child(2) {
            animation-delay: 0.8s;
        }
        ol li:nth-child(3) {
            animation-delay: 1.6s;
        }
        /* The path from one step to the next. */
        ol li:not(:last-child)::before {
            content: '';
            position: absolute;
            top: 100%;
            left: 30px;
            width: 4px;
            height: 14px;
            background: var(--sun);
            transform-origin: top;
            animation: reach 0.3s 0.5s both;
        }
        ol li:nth-child(2)::before {
            animation-delay: 1.3s;
        }
        sol-story-frame {
            height: 84px;
            border-radius: 14px;
        }
        section,
        ul {
            display: grid;
            gap: 8px;
        }
        ul li {
            padding: 12px 14px;
            border-radius: 14px;
            background: var(--panel);
            font-weight: 600;
        }
        @keyframes arrive {
            from {
                opacity: 0;
                transform: translateY(14px);
            }
        }
        @keyframes reach {
            from {
                transform: scaleY(0);
            }
        }
        @media (prefers-reduced-motion: reduce) {
            ol li,
            ol li::before {
                animation: none !important;
            }
        }
    `,
})
export class BeginComponent {
    protected readonly project = injectProject();
    protected readonly steps = STEPS;
    /** Nothing for a topic of their own. */
    protected readonly idea = computed(() => ideaOf(this.project().ideaId));
    protected readonly color = computed(
        () => topicOf(this.idea()?.topic ?? 'nature').color
    );
    protected readonly neighbors = computed(() =>
        neighborsOf(this.project().ideaId)
    );
    protected readonly look = computed(() => [
        WHO_CARES,
        ...(this.idea()?.look ?? OWN_TOPIC_LOOK),
    ]);
}
