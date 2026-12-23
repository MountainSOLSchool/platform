import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { ActivatedRoute } from '@angular/router';
import { AnswerFormComponent } from './answer-form.component';
import { Answers, finishAnswers } from './answers';
import { childScreens, sameAs, startChildAnswers } from './child-screens';
import { DetailsLoadingComponent } from './details-loading.component';
import { FamilyStore } from './family.store';
import { NotFoundComponent } from './not-found.component';
import { savingScreen } from './saving';

/** One of the short screens about one child. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-child-screen',
    imports: [
        AnswerFormComponent,
        DetailsLoadingComponent,
        MatButton,
        NotFoundComponent,
    ],
    template: `
        @if (!store.loaded.hasValue()) {
            <sol-details-loading />
        } @else if (screen(); as current) {
            <sol-answer-form
                [screen]="current"
                [answers]="answers()"
                [isSaving]="saving.isSaving()"
                [couldNotSave]="saving.couldNotSave()"
                (answersChange)="change($event)"
                (save)="save()"
            >
                @if (shared(); as offer) {
                    <button
                        start
                        mat-stroked-button
                        type="button"
                        (click)="copy(offer.answers)"
                    >
                        {{ offer.label }}
                    </button>
                }
            </sol-answer-form>
        } @else {
            <sol-details-not-found />
        }
    `,
})
export class ChildScreenComponent {
    protected readonly store = inject(FamilyStore);
    private readonly params = toSignal(inject(ActivatedRoute).paramMap);

    private readonly child = computed(() =>
        this.store
            .children()
            .find(({ id }) => id === this.params()?.get('child'))
    );
    protected readonly screen = computed(() => {
        const child = this.child();
        return child
            ? childScreens(child).find(
                  ({ id }) => id === this.params()?.get('screen')
              )
            : undefined;
    });
    protected readonly saving = savingScreen(
        computed(() => this.screen()?.key)
    );

    protected readonly answers = linkedSignal<Answers>(() => {
        const screen = this.screen();
        const child = this.child();
        if (!screen || !child) return {};
        return (
            this.store.unfinished(screen.key) ??
            startChildAnswers(screen, child.details)
        );
    });

    protected readonly shared = computed(() => {
        const screen = this.screen();
        const child = this.child();
        return screen && child
            ? sameAs(screen, child, this.store.children())
            : undefined;
    });

    /** Fills in what they share. The parent still reads it and saves it. */
    protected copy(shared: Answers): void {
        const answers = this.answers();
        this.change({
            ...answers,
            ...Object.fromEntries(
                Object.entries(shared).map(([section, fields]) => [
                    section,
                    { ...(answers[section] as object), ...(fields as object) },
                ])
            ),
        });
    }

    protected change(answers: Answers): void {
        this.answers.set(answers);
        const screen = this.screen();
        if (screen) this.store.keepUnfinished(screen.key, answers);
    }

    protected async save(): Promise<void> {
        const screen = this.screen();
        const child = this.child();
        if (!screen || !child) return;
        await this.saving.saveThenGo(
            () =>
                this.store.saveChild(screen, {
                    childId: child.id,
                    changes: finishAnswers(screen, this.answers()),
                }),
            () => this.store.entryAfter(screen.key)?.link ?? ['/enroll/details']
        );
    }
}
