import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    linkedSignal,
    output,
    untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import {
    type AskTeachersResponse,
    LONGEST_TEACHING_IDEA,
    TEACHING_DAYS,
    TEACHING_REPLIES,
    type TeachingAnswer,
    type TeachingReply,
} from '@sol/ts/firebase/api-types';

const NOTHING: TeachingAnswer = { replies: {}, days: [], idea: '' };

/** Where staff write down what one teacher said. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-teacher-answer',
    imports: [
        FormsModule,
        MatButton,
        MatButtonToggle,
        MatButtonToggleGroup,
        MatFormField,
        MatInput,
        MatLabel,
    ],
    templateUrl: './teacher-answer.component.html',
    styleUrl: './teacher-answer.component.css',
})
export class TeacherAnswerComponent {
    readonly teacher =
        input.required<AskTeachersResponse['teachers'][number]>();
    readonly units =
        input.required<ReadonlyArray<{ id: string; name: string }>>();
    readonly isSaving = input(false);
    readonly saved = output<TeachingAnswer>();
    readonly canceled = output<void>();

    private readonly teacherId = computed(() => this.teacher().id);
    /** Kept while the page saves something else, so nothing typed is lost. */
    protected readonly answer = linkedSignal<string, TeachingAnswer>({
        source: this.teacherId,
        computation: () => untracked(this.teacher).answer ?? NOTHING,
    });

    protected readonly days = TEACHING_DAYS;
    protected readonly choices = TEACHING_REPLIES.map((reply) => ({
        reply,
        label: reply[0].toUpperCase() + reply.slice(1),
    }));
    protected readonly longestIdea = LONGEST_TEACHING_IDEA;

    protected reply(unitId: string, reply: TeachingReply): void {
        this.change({
            replies: { ...this.answer().replies, [unitId]: reply },
        });
    }

    protected change(changes: Partial<TeachingAnswer>): void {
        this.answer.update((answer) => ({ ...answer, ...changes }));
    }

    protected clear(): void {
        this.answer.set(NOTHING);
    }
}
