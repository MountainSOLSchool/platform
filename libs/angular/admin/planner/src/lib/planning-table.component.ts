import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import {
    giveBackText,
    isClose,
    type Journey,
    list,
    needsAfter,
} from './semester-draft';

const FIRST_FEW = 8;

export interface PossibleClass {
    id: string;
    name: string;
    says: string;
    helps: string;
    more: string;
    isIn: boolean;
    toggle: () => void;
}

/** Put classes in the draft or take them out, and watch which students that moves forward. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-planning-table',
    imports: [MatButton, MatCheckbox],
    templateUrl: './planning-table.component.html',
    styleUrl: './planning-table.component.css',
})
export class PlanningTableComponent {
    readonly classes = input.required<ReadonlyArray<PossibleClass>>();
    /** Such as "7 students could graduate". */
    readonly title = input.required<string>();
    readonly journeys = input.required<ReadonlyArray<Journey>>();
    readonly taught = input.required<ReadonlySet<string>>();
    readonly showsNames = input.required<boolean>();
    /** "Could", or "might" for a later semester. */
    readonly might = input.required<string>();

    protected readonly showsAllClasses = signal(false);
    protected readonly showsEveryone = signal(false);

    /** Everything in the draft always shows. */
    protected readonly shownClasses = computed(() =>
        this.classes().filter(
            ({ isIn }, i) => isIn || this.showsAllClasses() || i < FIRST_FEW
        )
    );

    // Always in the same order, so people can see who changes.
    protected readonly close = computed(() =>
        this.toTiles(this.journeys().filter(isClose))
    );
    /** Everyone else, on the path they're nearest to finishing. */
    protected readonly further = computed(() => {
        const nearest = new Map<string, Journey>();
        for (const journey of this.journeys()) {
            const best = nearest.get(journey.studentId);
            if (!best || unitsLeft(journey) < unitsLeft(best)) {
                nearest.set(journey.studentId, journey);
            }
        }
        return this.toTiles(
            [...nearest.values()].filter((journey) => !isClose(journey))
        );
    });

    private toTiles(journeys: ReadonlyArray<Journey>) {
        return journeys.map((journey) => {
            const left = needsAfter(journey, this.taught());
            const total = journey.needs.length;
            const covered = total - left.length;
            return {
                id: `${journey.studentId} ${journey.path}`,
                name: this.showsNames() ? journey.name : 'Student',
                path: journey.path,
                squares: journey.needs.map((_, i) => i < covered),
                isDone: !left.length,
                note: !left.length
                    ? `${this.might() === 'might' ? 'Might' : 'Could'} graduate`
                    : covered
                      ? `${covered} of ${total} units covered`
                      : 'Nothing in this draft yet',
                needs: list([
                    ...(isClose(journey) ? left.map(({ title }) => title) : []),
                    ...(journey.giveBacks && (isClose(journey) || !left.length)
                        ? [giveBackText(journey.giveBacks)]
                        : []),
                ]),
            };
        });
    }
}

const unitsLeft = ({ needs, giveBacks }: Journey): number =>
    needs.length + giveBacks;
