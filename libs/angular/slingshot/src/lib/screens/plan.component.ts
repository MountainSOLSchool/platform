import {
    Component,
    computed,
    type ElementRef,
    inject,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ideaOf } from '../content/ideas';
import { QUESTIONS } from '../content/questions';
import { injectPosition, injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-plan',
    imports: [RouterLink, StageBarComponent],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="1"
            [back]="['/slingshot', project().id]"
        />
        <div class="scroll">
            <small class="line spread">
                <span>Question {{ index() + 1 }} of 4</span>
                @if (topicLink(); as link) {
                    <a [routerLink]="link">Look back at your topic</a>
                }
            </small>
            <h1 id="question">{{ question().question }}</h1>
            <p id="help">{{ question().help }}</p>
            <textarea
                #words
                aria-labelledby="question"
                aria-describedby="help"
                placeholder="Type here, or tap the microphone on your keyboard and talk"
                [value]="answer()"
                (input)="write(words.value)"
            ></textarea>
            @if (!answer()) {
                <div class="starts" role="group" aria-label="Ways to start">
                    @for (start of question().starts; track start) {
                        <button
                            type="button"
                            class="pill"
                            (click)="begin(start)"
                        >
                            {{ start.trim().replace(endComma, '') }}…
                        </button>
                    }
                </div>
            }
            <small
                >Your answers become the script for your video, and you can
                change them later. National Geographic recommends that you don’t
                use AI to write them.</small
            >
        </div>
        <div class="foot">
            @if (answer().trim()) {
                <a class="go" [routerLink]="next()">{{ nextLabel() }}</a>
            } @else {
                <button type="button" class="go" disabled>
                    {{ nextLabel() }}
                </button>
            }
        </div>
    `,
    styles: `
        textarea {
            min-height: 170px;
            font-size: 21px;
            font-weight: 600;
            line-height: 1.3;
        }
        .starts {
            display: flex;
            flex-wrap: wrap;
            gap: 8px;
        }
    `,
})
export class PlanComponent {
    private readonly store = inject(SlingshotStore);
    private readonly words =
        viewChild.required<ElementRef<HTMLTextAreaElement>>('words');

    protected readonly project = injectProject();
    protected readonly index = injectPosition('question');
    protected readonly question = computed(
        () => QUESTIONS[this.index()] ?? QUESTIONS[0]
    );
    protected readonly answer = computed(
        () => this.project().answers[this.question().key] ?? ''
    );
    private readonly isLast = computed(
        () => this.index() === QUESTIONS.length - 1
    );
    protected readonly nextLabel = computed(() =>
        this.isLast() ? 'Next: choose a layout' : 'Next question'
    );
    protected readonly next = computed(() => [
        '/slingshot',
        this.project().id,
        ...(this.isLast() ? ['layout'] : ['plan', this.index() + 2]),
    ]);
    protected readonly topicLink = computed(() => {
        const { id, ideaId } = this.project();
        return ideaOf(ideaId) && ['/slingshot', id, 'ideas', ideaId];
    });
    protected readonly endComma = /,$/;

    protected write(answer: string): void {
        this.store.answer(this.project().id, this.question().key, answer);
    }

    protected begin(start: string): void {
        const { nativeElement } = this.words();
        // Set here too, so the cursor lands after the words at once.
        nativeElement.value = start;
        this.write(start);
        nativeElement.focus();
        nativeElement.setSelectionRange(start.length, start.length);
    }
}
