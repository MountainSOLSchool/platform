import {
    afterNextRender,
    Component,
    type ElementRef,
    inject,
    Injector,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { drawingOf } from '../content/ideas';
import { KIND_NAMES, neighborsOf } from '../content/neighbors';
import { TOPICS, topicOf } from '../content/topics';
import type { TopicId } from '../model';
import { injectChooseIdea } from '../state/choose-idea';
import { IdeaBrowser } from '../state/idea-browser';
import { injectProjectIfAny } from '../state/route-state';
import { IconComponent } from './parts/icon.component';
import { StageBarComponent } from './parts/stage-bar.component';

/** Topics to swipe up through, one at a time, or all at once in a grid. */
@Component({
    selector: 'sol-slingshot-ideas',
    imports: [IconComponent, RouterLink, StageBarComponent],
    styleUrl: 'ideas.component.css',
    host: {
        '(window:keydown.arrowup)': 'move(-1, $event)',
        '(window:keydown.arrowdown)': 'move(1, $event)',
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
        <div class="head">
            <div class="line spread">
                <h1>{{ project() ? 'Choose a topic' : 'Topics' }}</h1>
                <div class="line">
                    @if (!browser.isGrid()) {
                        <button
                            type="button"
                            class="round"
                            aria-label="Show me one at random"
                            (click)="surprise()"
                        >
                            <sol-icon name="shuffle" />
                        </button>
                    }
                    <button type="button" class="pill" (click)="toggleGrid()">
                        @if (browser.isGrid()) {
                            One at a time
                        } @else {
                            <sol-icon name="grid" /> See all
                        }
                    </button>
                </div>
            </div>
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
        </div>
        @if (browser.isGrid()) {
            <div class="scroll">
                <ul class="grid">
                    @for (idea of browser.ideas(); track idea.id) {
                        <li>
                            <a
                                [routerLink]="[idea.id]"
                                (click)="browser.position.set($index)"
                            >
                                <img
                                    alt=""
                                    loading="lazy"
                                    [src]="drawingOf(idea)"
                                    [style.background]="
                                        topicOf(idea.topic).color
                                    "
                                />
                                <b>{{ idea.name }}</b>
                            </a>
                        </li>
                    }
                </ul>
            </div>
        } @else {
            <div class="browse">
                <ul #deck class="deck" tabindex="-1" (scroll)="follow()">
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
                                    <span
                                        >{{ idea.fact }}
                                        <span class="more"
                                            >Read more</span
                                        ></span
                                    >
                                </span>
                            </a>
                            <button
                                type="button"
                                class="go"
                                (click)="choose(idea.id)"
                            >
                                {{
                                    project()
                                        ? 'Choose this topic'
                                        : 'Make a video about this'
                                }}
                            </button>
                        </li>
                    }
                </ul>
                <span class="count">
                    <span class="unseen">Topic</span>
                    {{ browser.position() + 1 }} of
                    {{ browser.ideas().length }}
                </span>
                <div class="arrows">
                    <button
                        type="button"
                        class="round"
                        aria-label="Previous topic"
                        [disabled]="browser.position() === 0"
                        (click)="move(-1)"
                    >
                        <sol-icon name="up" />
                    </button>
                    <button
                        type="button"
                        class="round"
                        aria-label="Next topic"
                        [disabled]="
                            browser.position() === browser.ideas().length - 1
                        "
                        (click)="move(1)"
                    >
                        <sol-icon name="down" />
                    </button>
                </div>
            </div>
        }
        <div class="foot">
            <button type="button" class="alt" (click)="choose('own')">
                I have my own topic
            </button>
        </div>
    `,
})
export class IdeasComponent {
    private readonly injector = inject(Injector);
    protected readonly browser = inject(IdeaBrowser);
    protected readonly choose = injectChooseIdea();
    private readonly deck = viewChild<ElementRef<HTMLElement>>('deck');

    protected readonly project = injectProjectIfAny();
    protected readonly topics = TOPICS;
    protected readonly topicOf = topicOf;
    protected readonly neighborsOf = neighborsOf;
    protected readonly KIND_NAMES = KIND_NAMES;
    protected readonly drawingOf = drawingOf;

    constructor() {
        this.returnToCard();
    }

    protected filter(topic: TopicId | undefined): void {
        this.browser.topic.set(topic);
        this.deck()?.nativeElement.scrollTo({ top: 0, behavior: 'instant' });
    }

    protected toggleGrid(): void {
        this.browser.isGrid.update((isGrid) => !isGrid);
        this.returnToCard();
    }

    protected follow(): void {
        const deck = this.deck()?.nativeElement;
        // Leaving the screen can scroll it back to the top.
        if (!deck?.clientHeight) return;
        const tops = topsOf(deck);
        const distance = (top: number) => Math.abs(top - deck.scrollTop);
        const nearest = tops.reduce(
            (best, top, k) => (distance(top) < distance(tops[best]) ? k : best),
            0
        );
        this.browser.position.set(nearest);
    }

    protected move(by: number, event?: Event): void {
        if (this.browser.isGrid()) return;
        event?.preventDefault();
        const to = this.browser.position() + by;
        if (to >= 0 && to < this.browser.ideas().length) {
            this.showCard(to, 'smooth');
        }
    }

    protected surprise(): void {
        this.browser.surprise();
        this.showCard(this.browser.position(), 'instant');
    }

    private returnToCard(): void {
        afterNextRender(
            () => this.showCard(this.browser.position(), 'instant'),
            { injector: this.injector }
        );
    }

    private showCard(position: number, behavior: ScrollBehavior): void {
        const deck = this.deck()?.nativeElement;
        if (!deck) return;
        const isCalm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        deck.scrollTo({
            top: topsOf(deck)[position],
            behavior: isCalm ? 'instant' : behavior,
        });
    }
}

/** Where to scroll for each card. One with a lot of words can be taller. */
function topsOf(deck: HTMLElement): number[] {
    const cards = Array.from(deck.children) as HTMLElement[];
    return cards.map(({ offsetTop }) => offsetTop - cards[0].offsetTop);
}
