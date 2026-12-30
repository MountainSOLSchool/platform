import {
    afterNextRender,
    Component,
    type ElementRef,
    inject,
    Injector,
    signal,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { LAYOUTS } from '../content/layouts';
import { Notices } from '../state/notices';
import { withLayout } from '../state/project';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-layout',
    imports: [RouterLink, StageBarComponent],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="1"
            [back]="['/slingshot', project().id, 'plan', '4']"
        />
        <div class="scroll">
            <h1>Choose how to tell your story</h1>
            <p>
                A layout is a set of scenes to build your video from, with your
                answers already in the script. The bar shows how long each scene
                is. You can change the words and the lengths later.
            </p>
            @for (layout of layouts; track layout.id) {
                <button
                    type="button"
                    class="layout"
                    [attr.aria-pressed]="project().layoutId === layout.id"
                    (click)="choose(layout.id)"
                >
                    <b>{{ layout.name }}</b>
                    <span>{{ layout.about }}</span>
                    <span class="bar" aria-hidden="true">
                        @for (scene of layout.scenes; track $index) {
                            <i [style.flex-grow]="scene.seconds"></i>
                        }
                    </span>
                </button>
                @if (asking()?.layoutId === layout.id) {
                    <section class="panel">
                        <h2 #question tabindex="-1">
                            This would delete some of your work
                        </h2>
                        <p>
                            “{{ layout.name }}” has different scenes, so there
                            is no place for:
                        </p>
                        <ul>
                            @for (item of asking()?.lost; track item) {
                                <li>{{ item }}</li>
                            }
                        </ul>
                        <p>If you switch, this is deleted.</p>
                        <button
                            type="button"
                            class="go"
                            (click)="asking.set(undefined)"
                        >
                            Keep the layout I have
                        </button>
                        <button
                            type="button"
                            class="alt"
                            (click)="use(layout.id)"
                        >
                            Switch anyway
                        </button>
                    </section>
                }
            }
        </div>
        @if (!asking()) {
            <div class="foot">
                @if (project().layoutId) {
                    <a
                        class="go"
                        [routerLink]="['/slingshot', project().id, 'film']"
                        >Use this layout</a
                    >
                } @else {
                    <button type="button" class="go" disabled>
                        Use this layout
                    </button>
                }
            </div>
        }
    `,
    styles: `
        .layout {
            display: grid;
            gap: 6px;
            padding: 18px;
            border: 3px solid transparent;
            border-radius: 20px;
            background: var(--panel);
            color: var(--muted);
            font-size: 16px;
        }
        .layout[aria-pressed='true'] {
            border-color: var(--blue);
        }
        b {
            color: var(--ink);
            font-size: 22px;
            font-weight: 900;
            letter-spacing: -0.03em;
            line-height: 1;
        }
        .bar {
            display: flex;
            gap: 3px;
            height: 14px;
            margin-top: 8px;
        }
        i {
            flex: 1 1 0;
            border-radius: 4px;
            background: var(--blue);
        }
        i:nth-child(even) {
            background: var(--sun);
        }
        h2 {
            --size: 24px;
        }
        ul {
            margin: 0;
            padding-left: 20px;
        }
    `,
})
export class LayoutComponent {
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);
    private readonly injector = inject(Injector);
    private readonly question = viewChild<ElementRef<HTMLElement>>('question');

    protected readonly project = injectProject();
    protected readonly layouts = LAYOUTS;
    /** The layout that would drop some work, until they say yes or no. */
    protected readonly asking = signal<
        { layoutId: string; lost: string[] } | undefined
    >(undefined);

    protected choose(layoutId: string): void {
        this.asking.set(undefined);
        if (layoutId === this.project().layoutId) return;
        const { lost } = withLayout(this.project(), layoutId);
        if (!lost.length) {
            this.use(layoutId);
            return;
        }
        this.asking.set({ layoutId, lost });
        afterNextRender(
            () => {
                const question = this.question()?.nativeElement;
                question?.focus();
                question?.parentElement?.scrollIntoView({ block: 'nearest' });
            },
            { injector: this.injector }
        );
    }

    protected use(layoutId: string): void {
        const { hasMovedClips } = withLayout(this.project(), layoutId);
        this.asking.set(undefined);
        this.store.chooseLayout(this.project().id, layoutId);
        if (hasMovedClips) {
            this.notices.show(
                'Your clips are saved, but some moved to a different scene. Check each one.'
            );
        }
    }
}
