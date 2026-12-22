import {
    ChangeDetectionStrategy,
    Component,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { AnswerFormComponent } from '../details/answer-form.component';
import { Answers, finishAnswers } from '../details/answers';
import { NEW_CHILD_SCREEN, startChildAnswers } from '../details/child-screens';
import { DetailsLoadingComponent } from '../details/details-loading.component';
import { FamilyStore } from '../details/family.store';
import { savingScreen } from '../details/saving';

/** A name and birthday. Everything else is asked under their details. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-add-child',
    imports: [AnswerFormComponent, DetailsLoadingComponent],
    template: `
        @if (store.loaded.hasValue()) {
            <sol-answer-form
                [screen]="screen"
                [answers]="answers()"
                [isSaving]="saving.isSaving()"
                [couldNotSave]="saving.couldNotSave()"
                saveLabel="Add child"
                (answersChange)="change($event)"
                (save)="save()"
            />
        } @else {
            <sol-details-loading />
        }
    `,
})
export class AddChildComponent {
    protected readonly store = inject(FamilyStore);
    protected readonly screen = NEW_CHILD_SCREEN;
    protected readonly saving = savingScreen(signal(this.screen.key));

    protected readonly answers = linkedSignal<Answers>(
        () =>
            this.store.unfinished(this.screen.key) ??
            startChildAnswers(this.screen, {
                basics: {
                    lastName:
                        this.store.children().at(-1)?.lastName ??
                        this.store.family().contact?.lastName ??
                        '',
                },
            })
    );

    protected change(answers: Answers): void {
        this.answers.set(answers);
        this.store.keepUnfinished(this.screen.key, answers);
    }

    protected async save(): Promise<void> {
        await this.saving.saveThenGo(
            () =>
                this.store.saveChild(this.screen, {
                    changes: finishAnswers(this.screen, this.answers()),
                }),
            () => ['/enroll/who']
        );
    }
}
