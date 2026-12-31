import {
    afterNextRender,
    Component,
    type ElementRef,
    inject,
    viewChild,
} from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { drawingOf } from '../content/ideas';
import { KIND_NAMES, neighborsOf } from '../content/neighbors';
import { TOPICS, topicOf } from '../content/topics';
import type { TopicId } from '../model';
import { IdeaBrowser } from '../state/idea-browser';
import { stageLink } from '../state/project';
import { injectProjectIfAny } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { IconComponent } from './parts/icon.component';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-ideas',
    imports: [IconComponent, RouterLink, StageBarComponent],
    styleUrl: 'ideas.component.css',
    host: {
        '(window:keydown.arrowleft)': 'move(-1, $event)',
        '(window:keydown.arrowright)': 'move(1, $event)',
    },
    template: `
        @if (project(); as project) {
            <sol-stage-bar
                [project]="project"
                [current]="0"
                [back]="['/slingshot', project.id]"
            />
        } @else {
            <div class="top on-blue">
                <a class="round" routerLink="/slingshot" aria-label="Back">
                    <sol-icon name="back" />
                </a>
                National Geographic Slingshot Challenge
            </div>
        }
        <div class="scroll">
            <div class="line spread beside">
                <h1>{{ project() ? 'Choose a topic' : 'Topics' }}</h1>
                <span class="count">
                    <span class="unseen">Topic</span>
                    {{ browser.position() + 1 }} of
                    {{ browser.ideas().length }}
                </span>
            </div>
            <p class="lead">
                Each one is on this list because someone in or near West
                Virginia is already working on it or talking about it.
            </p>
            <div class="slide" role="group" aria-label="Areas">
                <button
                    type="button"
                    class="pill"
                    [attr.aria-pressed]="!browser.topic()"
                    (click)="filter(undefined)"
                >
                    All
                </button>
                @for (topic of topics; track topic.id) {
                    <button
                        type="button"
                        class="pill"
                        [attr.aria-pressed]="browser.topic() === topic.id"
                        (click)="filter(topic.id)"
                    >
                        {{ topic.name }}
                    </button>
                }
            </div>
            <div class="browse">
                <ul #deck class="slide deck" (scroll)="follow()">
                    @for (idea of browser.ideas(); track idea.id) {
                        <li>
                            <a
                                [routerLink]="[idea.id]"
                                (click)="browser.position.set($index)"
                            >
                                <img
                                    alt=""
                                    [attr.loading]="
                                        $index > 2 ? 'lazy' : 'eager'
                                    "
                                    [src]="drawingOf(idea)"
                                    [style.background]="
                                        topicOf(idea.topic).color
                                    "
                                />
                                <span class="words">
                                    <b>{{ idea.name }}</b>
                                    @if (neighborsOf(idea.id)[0]; as near) {
                                        <span class="near">
                                            {{ KIND_NAMES[near.kind] }}:
                                            {{ near.who }}, {{ near.place }}
                                        </span>
                                    }
                                    <span>{{ idea.fact }}</span>
                                </span>
                            </a>
                        </li>
                    }
                </ul>
                <button
                    type="button"
                    class="round arrow"
                    aria-label="Previous topic"
                    [disabled]="browser.position() === 0"
                    (click)="move(-1)"
                >
                    <sol-icon name="back" />
                </button>
                <button
                    type="button"
                    class="round arrow is-next"
                    aria-label="Next topic"
                    [disabled]="
                        browser.position() === browser.ideas().length - 1
                    "
                    (click)="move(1)"
                >
                    <sol-icon name="forward" />
                </button>
            </div>
        </div>
        <div class="foot">
            <button type="button" class="go" (click)="surprise()">
                <sol-icon name="shuffle" /> Show me one at random
            </button>
            <button type="button" class="alt" (click)="useOwn()">
                I have my own topic
            </button>
        </div>
    `,
})
export class IdeasComponent {
    private readonly route = inject(ActivatedRoute);
    private readonly router = inject(Router);
    private readonly store = inject(SlingshotStore);
    protected readonly browser = inject(IdeaBrowser);
    private readonly deck = viewChild.required<ElementRef<HTMLElement>>('deck');

    protected readonly project = injectProjectIfAny();
    protected readonly topics = TOPICS;
    protected readonly topicOf = topicOf;
    protected readonly neighborsOf = neighborsOf;
    protected readonly KIND_NAMES = KIND_NAMES;
    protected readonly drawingOf = drawingOf;

    constructor() {
        afterNextRender(() =>
            this.showCard(this.browser.position(), 'instant')
        );
    }

    protected filter(topic: TopicId | undefined): void {
        this.browser.topic.set(topic);
        this.deck().nativeElement.scrollTo({ left: 0, behavior: 'instant' });
    }

    protected follow(): void {
        const deck = this.deck().nativeElement;
        const position = Math.round(deck.scrollLeft / cardStep(deck));
        const last = this.browser.ideas().length - 1;
        this.browser.position.set(Math.max(0, Math.min(last, position)));
    }

    protected move(by: number, event?: Event): void {
        event?.preventDefault();
        const to = this.browser.position() + by;
        if (to >= 0 && to < this.browser.ideas().length) {
            this.showCard(to, 'smooth');
        }
    }

    protected surprise(): void {
        void this.router.navigate([this.browser.surprise()], {
            relativeTo: this.route,
        });
    }

    protected async useOwn(): Promise<void> {
        await this.store.ready;
        const { id } = this.project() ?? this.store.start();
        this.store.chooseIdea(id, 'own');
        const project = this.store.find(id);
        const link = project && stageLink(project, 1);
        if (link && 'path' in link) await this.router.navigate(link.path);
    }

    private showCard(position: number, behavior: ScrollBehavior): void {
        const deck = this.deck().nativeElement;
        const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        deck.scrollTo({
            left: position * cardStep(deck),
            behavior: isCalm ? 'instant' : behavior,
        });
    }
}

/** From the start of one card to the start of the next. */
function cardStep(deck: HTMLElement): number {
    const [first, second] = Array.from(deck.children) as HTMLElement[];
    return second ? second.offsetLeft - first.offsetLeft : deck.clientWidth;
}
