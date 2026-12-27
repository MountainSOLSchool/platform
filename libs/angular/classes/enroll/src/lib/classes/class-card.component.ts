import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { SemesterClass } from '@sol/classes/domain';
import { MarkdownComponent } from 'ngx-markdown';
import { canPick } from '../basket';
import {
    describeDates,
    describeDays,
    describeGrades,
    describePrice,
} from '../describe-class';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';
import { ClassExtrasComponent } from './class-extras.component';
import { UnitReadiness } from './unit-readiness';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-enroll-class-card',
    imports: [ClassExtrasComponent, MarkdownComponent, MatButton, MatIcon],
    templateUrl: './class-card.component.html',
    styleUrl: './class-card.component.css',
    host: {
        '[class.picked]': 'isPicked()',
        '[attr.data-class-id]': 'class().id',
    },
})
export class ClassCardComponent {
    protected readonly store = inject(EnrollStore);
    private readonly family = inject(FamilyStore);
    private readonly readiness = inject(UnitReadiness);

    readonly class = input.required<SemesterClass>();

    protected readonly isOpen = signal(false);
    protected readonly photoFailed = signal(false);
    protected readonly isPicked = computed(
        () => this.class().id in this.store.picks()
    );
    protected readonly canPick = computed(() => canPick(this.class()));
    /** Everyone going who's already in it. Offered while anyone isn't. */
    protected readonly alreadyIn = computed(() => {
        const going = this.family.going();
        const names = going
            .filter(({ enrolledClassIds }) =>
                enrolledClassIds.includes(this.class().id)
            )
            .map(({ firstName }) => firstName);
        return names.length > 0 && names.length === going.length
            ? `${new Intl.ListFormat('en-US').format(names)} ${names.length === 1 ? 'is' : 'are'} in this`
            : undefined;
    });
    protected readonly readyFor = computed(() =>
        this.readiness.readyFor(this.class())
    );
    protected readonly when = computed(() =>
        [describeDays(this.class().weekday), this.class().dailyTimes]
            .filter(Boolean)
            .join(', ')
    );
    protected readonly dates = computed(() => describeDates(this.class()));
    protected readonly facts = computed(() => [
        describeGrades(this.class()),
        describePrice(this.class()),
    ]);
    protected readonly instructors = computed(() =>
        this.class()
            .instructors.map(({ firstName, lastName }) =>
                `${firstName} ${lastName}`.trim()
            )
            .filter(Boolean)
            .join(', ')
    );

    protected toggle(): void {
        if (this.isPicked()) {
            this.store.remove([this.class()]);
        } else {
            this.store.add([this.class()]);
        }
    }
}
