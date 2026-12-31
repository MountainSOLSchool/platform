import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { ideaOf } from '../content/ideas';
import { layoutOf } from '../content/layouts';
import { Notices } from '../state/notices';
import {
    hasSound,
    nextStage,
    stageLink,
    STAGES,
    stagesDone,
} from '../state/project';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { IconComponent } from './parts/icon.component';
import { MinuteBarComponent } from './parts/minute-bar.component';

@Component({
    selector: 'sol-slingshot-project',
    imports: [IconComponent, MinuteBarComponent, RouterLink],
    template: `
        <div class="top line spread">
            <a class="round" routerLink="/slingshot" aria-label="All videos">
                <sol-icon name="back" />
            </a>
            <a class="pill" routerLink="send">{{ deadline() }}</a>
        </div>
        <div class="scroll">
            <h1>{{ project().title || 'My video' }}</h1>
            @if (project().scenes.length) {
                <sol-minute-bar [project]="project()" />
            }
            @if (project().isExample) {
                <p>
                    This is an example. You can open every step and change
                    anything, but nothing you do here is saved.
                </p>
            }
            <section class="next on-blue">
                <p class="where">Step {{ next().step }} of 5</p>
                <h2>{{ next().title }}</h2>
                <p>{{ next().about }}</p>
                <a class="go" [routerLink]="next().path">{{ next().action }}</a>
            </section>
            <div>
                @for (stage of stages(); track stage.name; let k = $index) {
                    <button type="button" class="stage" (click)="open(k)">
                        <span class="tick" [class.is-done]="stage.isDone">
                            @if (stage.isDone) {
                                <sol-icon name="check" />
                                <span class="unseen">Done:</span>
                            }
                        </span>
                        <b>{{ stage.name }}</b>
                        <span class="note">{{ stage.note }}</span>
                    </button>
                }
                <a class="stage" routerLink="send">
                    <span
                        class="tick"
                        [class.is-done]="project().checks['parent']"
                    >
                        @if (project().checks['parent']) {
                            <sol-icon name="check" />
                            <span class="unseen">Done:</span>
                        }
                    </span>
                    <b>Permission</b>
                    <span class="note">If you’re under 18</span>
                </a>
            </div>
            @if (project().isExample) {
                <a class="alt" routerLink="/slingshot"
                    >Go back and start my own</a
                >
            } @else {
                <a class="alt" routerLink="move">Continue on another phone</a>
            }
        </div>
    `,
    styles: `
        .top {
            padding: 14px 16px 6px;
        }
        .next {
            --size: 32px;
            display: grid;
            gap: 10px;
            padding: 24px;
            border-radius: 24px;
        }
        .where {
            font-size: 15px;
            font-weight: 700;
        }
        .go {
            margin-top: 8px;
        }
        .stage {
            display: flex;
            align-items: center;
            gap: 14px;
            width: 100%;
            min-height: 64px;
            padding: 10px 0;
            border-top: 2px solid var(--panel-2);
            text-decoration: none;
        }
        b {
            font-size: 22px;
            font-weight: 900;
            letter-spacing: -0.03em;
        }
        .note {
            margin-left: auto;
            color: var(--muted);
            font-size: 15px;
            text-align: right;
        }
        .tick {
            position: relative;
            display: grid;
            flex: none;
            place-items: center;
            width: 32px;
            height: 32px;
            border: 3px solid #7d95a2;
            border-radius: 50%;
            --icon: 18px;
            --icon-line: 4;
        }
        .is-done {
            border-color: var(--accent);
            background: var(--blue);
            color: #fff;
        }
    `,
})
export class ProjectComponent {
    private readonly router = inject(Router);
    private readonly notices = inject(Notices);
    private readonly store = inject(SlingshotStore);

    protected readonly project = injectProject();

    protected readonly deadline = computed(() => {
        const days = this.store.daysLeft();
        if (days === undefined) return 'How to send it';
        if (days === 0) return 'Due today';
        return days === 1 ? 'Due tomorrow' : `Due in ${days} days`;
    });

    protected readonly stages = computed(() => {
        const project = this.project();
        const { scenes } = project;
        const done = stagesDone(project);
        const notes = [
            project.ideaId === 'own'
                ? 'My own topic'
                : (ideaOf(project.ideaId)?.name ?? ''),
            layoutOf(project.layoutId)?.name ?? '4 questions',
            scenes.length &&
                `${scenes.filter((s) => s.clip).length} of ${scenes.length} scenes`,
            scenes.length &&
                `${scenes.filter(hasSound).length} of ${scenes.length} scenes`,
            project.isMade ? 'Finished' : '',
        ];
        return STAGES.map((name, k) => ({
            name,
            isDone: done[k],
            note: notes[k] || '',
        }));
    });

    protected readonly next = computed(() => {
        const project = this.project();
        const { id, scenes } = project;
        const base = ['/slingshot', id];
        const stage = nextStage(project);
        const link = stageLink(project, stage);
        const path = 'path' in link ? link.path : base;
        if (stage === 0) {
            return {
                step: 1,
                title: 'Choose a topic',
                about: 'Choose an environmental problem you want to help solve. You can read about 40 of them here, or use your own.',
                action: 'Look at topics',
                path,
            };
        }
        if (stage === 1) {
            return {
                step: 2,
                ...(path.includes('layout')
                    ? {
                          title: 'Choose how to tell your story',
                          about: 'Choose the scenes your video will have. Your answers are already saved.',
                          action: 'Choose a layout',
                      }
                    : {
                          title: 'Plan what you’ll say',
                          about: 'Answer four questions about the problem and your idea. Your answers become the script for your video.',
                          action: 'Answer the questions',
                      }),
                path,
            };
        }
        if (stage === 2) {
            const index = scenes.findIndex((s) => !s.clip);
            const { name, seconds, hint } = scenes[index];
            return {
                step: 3,
                title: `Film scene ${index + 1}: ${name}`,
                about: `This scene is ${seconds} seconds long. Suggested shot: ${hint[0].toLowerCase()}${hint.slice(1)}`,
                action: 'Film this scene',
                path: [...base, 'film', `${index + 1}`],
            };
        }
        if (stage === 3) {
            const { name } = scenes.find((s) => !hasSound(s)) ?? scenes[0];
            return {
                step: 4,
                title: `Record your voice for “${name}”`,
                about: 'Read your script out loud while the scene plays. You can record it again as many times as you like.',
                action: 'Record my voice',
                path,
            };
        }
        if (project.isMade && !this.store.hasMade(id)) {
            return {
                step: 5,
                title: 'You finished this video earlier',
                about: 'Look for it in the photos or downloads on your phone. If it isn’t there, you can make it again.',
                action: 'Make it again',
                path,
            };
        }
        if (project.isMade) {
            return {
                step: 5,
                title: 'Send in your video',
                about: 'Your video is finished. The last thing to do is upload it on the challenge website.',
                action: 'See how to send it',
                path: [...base, 'send'],
            };
        }
        return {
            step: 5,
            title: 'Finish your video',
            about: 'Watch your scenes in order, then save them as one video.',
            action: 'Watch my video',
            path,
        };
    });

    protected open(stage: number): void {
        const link = stageLink(this.project(), stage);
        if ('problem' in link) this.notices.show(link.problem);
        else void this.router.navigate(link.path);
    }
}
