import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import type { Project } from '../../model';
import { Notices } from '../../state/notices';
import { stageLink, STAGES, stagesDone } from '../../state/project';
import { IconComponent } from './icon.component';

/** Back, and the five stages every video goes through. */
@Component({
    selector: 'sol-stage-bar',
    imports: [IconComponent, RouterLink],
    template: `
        <a class="round" [routerLink]="back()" aria-label="Back">
            <sol-icon name="back" />
        </a>
        <nav aria-label="Stages">
            @for (stage of stages(); track stage.name; let k = $index) {
                <button
                    type="button"
                    [class.is-done]="stage.isDone"
                    [attr.aria-current]="k === current() ? 'step' : null"
                    (click)="open(k)"
                >
                    {{ stage.name }}
                    @if (stage.isDone) {
                        <span class="unseen">, done</span>
                    }
                </button>
            }
        </nav>
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            gap: 8px;
            padding: 14px 14px 6px 16px;
        }
        nav {
            display: flex;
            flex: 1;
            flex-wrap: wrap;
            gap: 3px;
        }
        button {
            flex: 1 1 0;
            min-width: max-content;
            min-height: 44px;
            padding: 8px 0 6px;
            color: var(--muted);
            font-size: 13px;
            font-weight: 700;
            text-align: center;
        }
        button::before {
            content: '';
            display: block;
            height: 6px;
            margin-bottom: 6px;
            border-radius: 9px;
            background: var(--panel-2);
        }
        [aria-current] {
            color: #fff;
        }
        [aria-current]::before {
            background: linear-gradient(
                90deg,
                var(--gold) 50%,
                var(--panel-2) 50%
            );
        }
        .is-done::before {
            background: var(--gold);
        }
    `,
})
export class StageBarComponent {
    private readonly router = inject(Router);
    private readonly notices = inject(Notices);

    readonly project = input.required<Project>();
    readonly current = input.required<number>();
    readonly back = input.required<string[]>();

    protected readonly stages = computed(() => {
        const done = stagesDone(this.project());
        return STAGES.map((name, k) => ({ name, isDone: done[k] }));
    });

    protected open(stage: number): void {
        const link = stageLink(this.project(), stage);
        if ('problem' in link) this.notices.show(link.problem);
        else void this.router.navigate(link.path);
    }
}
