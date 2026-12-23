import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { SemesterClassGroup } from '@sol/classes/domain';
import { canPick } from '../basket';
import { money } from '../describe-class';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';
import { ClassCardComponent } from './class-card.component';

/** Classes that cost less together, such as a morning and an afternoon. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-class-bundle',
    imports: [ClassCardComponent, MatButton, MatIcon],
    template: `
        <div class="bundle">
            <div>
                <h3>{{ group().name }}</h3>
                <p>
                    {{
                        group().classes.length === 2
                            ? 'Both'
                            : 'All ' + group().classes.length
                    }}
                    for
                    {{ money(group().cost) }}
                    @if (savings() > 0) {
                        <b>Save {{ money(savings()) }}</b>
                    }
                </p>
            </div>
            @if (isPicked()) {
                <button
                    mat-flat-button
                    type="button"
                    [attr.aria-label]="'Remove all of ' + group().name"
                    (click)="store.remove(group().classes)"
                >
                    <mat-icon>check</mat-icon>
                    All added
                </button>
            } @else if (canPick()) {
                <button
                    mat-stroked-button
                    type="button"
                    [attr.aria-label]="'Add all of ' + group().name"
                    (click)="store.add(group().classes)"
                >
                    Add all
                </button>
            }
        </div>
        @for (class of group().classes; track class.id) {
            <sol-enroll-class-card [class]="class" />
        }
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            gap: 10px;
            padding: 12px;
            border-radius: 24px;
            background: var(--enroll-tint);
        }
        .bundle {
            --mat-button-filled-container-height: 48px;
            --mat-button-filled-label-text-size: 16px;
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 10px;
            padding: 4px;
        }
        h3 {
            margin: 0;
            font-size: 22px !important;
            font-weight: 600;
        }
        p {
            margin: 0;
        }
        b {
            margin-left: 6px;
            color: var(--sol-primary);
        }
    `,
})
export class ClassBundleComponent {
    protected readonly store = inject(EnrollStore);
    private readonly family = inject(FamilyStore);
    protected readonly money = money;

    readonly group = input.required<SemesterClassGroup>();

    protected readonly isPicked = computed(() =>
        this.group().classes.every(({ id }) => id in this.store.picks())
    );
    /** Not when someone going is in part of it: they can't take that again. */
    protected readonly canPick = computed(() =>
        this.group().classes.every(
            (aClass) =>
                canPick(aClass) &&
                !this.family
                    .going()
                    .some(({ enrolledClassIds }) =>
                        enrolledClassIds.includes(aClass.id)
                    )
        )
    );
    protected readonly savings = computed(
        () =>
            this.group().classes.reduce((sum, { cost }) => sum + cost, 0) -
            this.group().cost
    );
}
