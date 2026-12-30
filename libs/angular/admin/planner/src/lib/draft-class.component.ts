import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    output,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatOption, MatSelect } from '@angular/material/select';
import { RouterLink } from '@angular/router';
import type { DraftClass, PlannedClass } from '@sol/classes/domain';
import {
    type AskTeachersResponse,
    LONGEST_DRAFT_TEXT,
    TEACHING_DAYS,
    type TeachingDay,
} from '@sol/ts/firebase/api-types';
import { fullName } from './ask-teachers';
import { DAY_NAMES } from './semester-draft';

/** One class in the draft, and a form for changing it. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-draft-class',
    imports: [
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        MatOption,
        MatSelect,
        RouterLink,
    ],
    templateUrl: './draft-class.component.html',
    styleUrl: './draft-class.component.css',
})
export class DraftClassComponent {
    readonly draftClass = input.required<PlannedClass>();
    readonly semesterId = input.required<string>();
    readonly title = input.required<string>();
    /** The units it teaches, in words. */
    readonly units = input.required<string>();
    readonly says = input.required<{ text: string; isReady: boolean }>();
    readonly close = input.required<string>();
    readonly others = input.required<string>();
    readonly teachers = input.required<AskTeachersResponse['teachers']>();
    /** Every unit it could teach. */
    readonly choices =
        input.required<ReadonlyArray<{ id: string; name: string }>>();
    readonly isEditing = input(false);
    readonly changed = output<Partial<DraftClass>>();
    readonly editing = output<boolean>();
    readonly takenOut = output<void>();

    protected readonly longest = LONGEST_DRAFT_TEXT;
    protected readonly days = TEACHING_DAYS.map((id) => ({
        id,
        name: DAY_NAMES[id],
    }));
    protected readonly dayName = computed(
        () => DAY_NAMES[this.draftClass().day as TeachingDay]
    );
    protected readonly teacherChoices = computed(() =>
        this.teachers().map((teacher) => ({
            id: teacher.id,
            name: teacher.answer?.days.length
                ? `${fullName(teacher)} (free ${teacher.answer.days.join(', ')})`
                : fullName(teacher),
        }))
    );
    protected readonly teacherName = computed(() => {
        const { teacherId } = this.draftClass();
        const teacher = this.teachers().find(({ id }) => id === teacherId);
        return teacher && fullName(teacher);
    });

    /** What was agreed no longer holds once one of these changes. */
    protected change(changes: Partial<DraftClass>): void {
        this.changed.emit({
            ...changes,
            ...(this.draftClass().isAgreed && { isAgreed: false }),
        });
    }

    protected valueOf(event: Event): string {
        return (event.target as HTMLInputElement).value.trim();
    }
}
