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
            <h1>{{ project().title || 'New video' }}</h1>
            @if (project().scenes.length) {
                <sol-minute-bar [project]="project()" />
            }
            <section class="next on-gold">
                <h2>{{ next().title }}</h2>
                <p>{{ next().about }}</p>
                <a class="go is-dark" [routerLink]="next().path">{{
                    next().action
                }}</a>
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
                    <b>Ask a parent</b>
                    <span class="note">Do this early</span>
                </a>
            </div>
        </div>
    `,
    styles: `
        .top {
            padding: 14px 16px 6px;
        }
        .next {
            --size: 42px;
            display: grid;
            gap: 10px;
            padding: 24px;
            border-radius: 32px;
            background: var(--gold);
            color: var(--ink);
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
            border: 3px solid #7a7467;
            border-radius: 50%;
            --icon: 18px;
            --icon-line: 4;
        }
        .is-done {
            border-color: var(--gold);
            background: var(--gold);
            color: var(--ink);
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
        if (days === undefined) return 'How to share it';
        if (days === 0) return 'Due today';
        return days === 1 ? '1 day left' : `${days} days left`;
    });

    protected readonly stages = computed(() => {
        const project = this.project();
        const { scenes } = project;
        const done = stagesDone(project);
        const notes = [
            project.ideaId === 'own'
                ? 'My own idea'
                : (ideaOf(project.ideaId)?.name ?? ''),
            layoutOf(project.layoutId)?.name ?? '4 questions',
            scenes.length &&
                `${scenes.filter((s) => s.clip).length} of ${scenes.length}`,
            scenes.length &&
                `${scenes.filter(hasSound).length} of ${scenes.length}`,
            project.isMade ? 'Made' : '',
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
                title: 'Pick your idea',
                about: 'Find something you care about.',
                action: 'Look at ideas',
                path,
            };
        }
        if (stage === 1) {
            return {
                title: 'Plan your story',
                about: 'Four short questions. Your own words.',
                action: path.includes('layout')
                    ? 'Pick a layout'
                    : 'Answer the questions',
                path,
            };
        }
        if (stage === 2) {
            const index = scenes.findIndex((s) => !s.clip);
            const { name, seconds, hint } = scenes[index];
            return {
                title: `Film “${name}”`,
                about: `${seconds} seconds. ${hint}`,
                action: 'Film it',
                path: [...base, 'film', `${index + 1}`],
            };
        }
        if (stage === 3) {
            const { name } = scenes.find((s) => !hasSound(s)) ?? scenes[0];
            return {
                title: `Say “${name}”`,
                about: 'Read your words out loud. Redo it as often as you like.',
                action: 'Record my voice',
                path,
            };
        }
        if (project.isMade && !this.store.hasMade(id)) {
            return {
                title: 'You made this before',
                about: 'If you saved it to your phone, send it in. If you can’t find it, make it again.',
                action: 'Make it again',
                path,
            };
        }
        if (project.isMade) {
            return {
                title: 'Send it in',
                about: 'Your video is ready for National Geographic.',
                action: 'Show me how',
                path: [...base, 'send'],
            };
        }
        return {
            title: 'Put it together',
            about: 'Watch it, then make your video.',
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
