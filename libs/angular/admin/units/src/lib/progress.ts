import type {
    GetCompletedUnitsResponse,
    RepeatableCompletion,
    UnitSummary,
    UpdateCompletedUnitsRequest,
} from '@sol/ts/firebase/api-types';

/** `key` tells apart two completions of a unit on the same day. */
export type GiveBack = RepeatableCompletion & { key: string };

/** What a student has completed. */
export interface Progress {
    unitIds: ReadonlyArray<string>;
    giveBacks: ReadonlyArray<GiveBack>;
}

export interface Change {
    kind: 'added' | 'removed' | 'changed';
    text: string;
}

export function toProgress({
    completedUnits,
}: GetCompletedUnitsResponse): Progress {
    return {
        unitIds: completedUnits.flatMap((unit) =>
            unit.type === 'regular' ? [unit.unitId] : []
        ),
        giveBacks: completedUnits.flatMap((unit, index) =>
            unit.type === 'repeatable'
                ? [
                      {
                          key: `saved-${index}`,
                          unitId: unit.unitId,
                          recordedDate: unit.recordedDate,
                          appliedToPath: unit.appliedToPath,
                      },
                  ]
                : []
        ),
    };
}

/** Everything the student has completed, because saving replaces all of it. */
export function toRequest(
    studentId: string,
    { unitIds, giveBacks }: Progress
): UpdateCompletedUnitsRequest {
    return {
        studentId,
        completedUnitIds: [...new Set(unitIds)],
        repeatableCompletions: giveBacks.map(
            ({ unitId, recordedDate, appliedToPath }) => ({
                unitId,
                recordedDate,
                appliedToPath,
            })
        ),
    };
}

export function setUnit(
    progress: Progress,
    unitId: string,
    isComplete: boolean
): Progress {
    const others = progress.unitIds.filter((id) => id !== unitId);
    return { ...progress, unitIds: isComplete ? [...others, unitId] : others };
}

export function describeChanges(
    before: Progress,
    after: Progress,
    units: Readonly<Record<string, UnitSummary>>
): Array<Change> {
    const nameOf = (unitId: string) => units[unitId]?.name ?? unitId;
    const path = ({ appliedToPath }: GiveBack) => appliedToPath ?? 'no path';
    const added = after.unitIds.filter((id) => !before.unitIds.includes(id));
    const removed = before.unitIds.filter((id) => !after.unitIds.includes(id));

    return [
        ...added.map((id): Change => ({ kind: 'added', text: nameOf(id) })),
        ...removed.map((id): Change => ({ kind: 'removed', text: nameOf(id) })),
        ...after.giveBacks.flatMap((now): Array<Change> => {
            const was = before.giveBacks.find(({ key }) => key === now.key);
            const name = nameOf(now.unitId);
            if (!was)
                return [{ kind: 'added', text: `${name}, for ${path(now)}` }];
            return was.appliedToPath === now.appliedToPath
                ? []
                : [
                      {
                          kind: 'changed',
                          text: `${name}, from ${path(was)} to ${path(now)}`,
                      },
                  ];
        }),
        ...before.giveBacks
            .filter(
                (was) => !after.giveBacks.some(({ key }) => key === was.key)
            )
            .map((was): Change => ({
                kind: 'removed',
                text: `${nameOf(was.unitId)}, for ${path(was)}`,
            })),
    ];
}

export function formatDate(date: string): string {
    // A day on its own is midnight UTC, which is the day before here.
    const parsed = new Date(date.length === 10 ? `${date}T00:00` : date);
    return isNaN(parsed.getTime()) ? date : parsed.toLocaleDateString('en-US');
}
