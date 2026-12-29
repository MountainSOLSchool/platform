import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
    MatButtonToggle,
    MatButtonToggleGroup,
} from '@angular/material/button-toggle';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ActivatedRoute } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { CurriculumLoader } from '@sol/angular/units';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    LONGEST_TEACHING_IDEA,
    TEACHING_DAYS,
    TEACHING_REPLIES,
    type TeacherAnswerRequest,
    type TeacherAnswerResponse,
    type TeachingAnswer,
    type TeachingReply,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map } from 'rxjs';
import { reasonToTeach, semesterName } from './ask-teachers';

/**
 * A teacher says what they'd teach and when they're free. They open it from a
 * private link without signing in, so it only ever has counts of students.
 */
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
        MatProgressSpinner,
    ],
    templateUrl: './teacher-answer.component.html',
    styleUrl: './teacher-answer.component.css',
})
export class TeacherAnswerComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly curriculum = inject(CurriculumLoader).curriculum;

    private readonly linkId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('linkId') ?? '')
        ),
        { requireSync: true }
    );

    protected readonly page = rxResource({
        params: () => this.linkId(),
        stream: ({ params: linkId }) =>
            forkJoin({
                ask: this.request({ linkId }),
                curriculum: this.curriculum,
            }).pipe(
                map(({ ask, curriculum: { units } }) => ({
                    ...ask,
                    semester: semesterName(ask.semesterId),
                    units: ask.units
                        .filter(({ unitId }) => units[unitId])
                        .map((unit) => ({
                            id: unit.unitId,
                            name: units[unit.unitId].name,
                            reason: reasonToTeach(unit),
                        })),
                }))
            ),
    });

    protected readonly answer = linkedSignal<TeachingAnswer>(
        () =>
            (this.page.hasValue() ? this.page.value().answer : undefined) ?? {
                replies: {},
                days: [],
                idea: '',
            }
    );
    protected readonly isEmpty = computed(() => {
        const { replies, days, idea } = this.answer();
        return !Object.keys(replies).length && !days.length && !idea.trim();
    });
    protected readonly state = signal<'editing' | 'sending' | 'sent' | 'error'>(
        'editing'
    );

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
        this.state.set('editing');
    }

    protected async send(): Promise<void> {
        this.state.set('sending');
        try {
            await firstValueFrom(
                this.request({ linkId: this.linkId(), answer: this.answer() })
            );
            this.state.set('sent');
        } catch {
            this.state.set('error');
        }
    }

    private request(body: TeacherAnswerRequest) {
        return requestOrThrow<TeacherAnswerResponse>(
            this.functions,
            'teacherAnswer',
            body
        );
    }
}
