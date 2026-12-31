/** A class staff are thinking of running. Names no students. */
export interface DraftClass {
    /** Empty until staff name it. */
    title: string;
    unitIds: ReadonlyArray<string>;
    /** Empty until someone is chosen. */
    teacherId: string;
    /** Such as "Thu", or empty. */
    day: string;
    /** Who it's for, in staff's own words. */
    audience: string;
    isAgreed: boolean;
    /** Taken out, but kept as it was in case it goes back in. */
    isOut: boolean;
}

export interface PlannedClass extends DraftClass {
    id: string;
    /** The real class made from it. From then on, neither changes the other. */
    madeId?: string;
}

export interface SemesterDraft {
    id: string;
    name: string;
    classes: ReadonlyArray<PlannedClass>;
}

export interface SemesterDrafts {
    drafts: ReadonlyArray<SemesterDraft>;
    /** The draft staff are going with. */
    pickedId?: string;
}

/** Each says only what changed, so two admins' changes don't undo each other. */
export type DraftChange =
    | { type: 'add'; draft: SemesterDraft }
    | { type: 'rename'; draftId: string; name: string }
    | { type: 'delete'; draftId: string }
    | { type: 'pick'; draftId: string; isPicked: boolean }
    | {
          type: 'addClass';
          draftId: string;
          added: PlannedClass;
      }
    | {
          type: 'changeClass';
          draftId: string;
          classId: string;
          to: Partial<DraftClass>;
      }
    | { type: 'removeClass'; draftId: string; classId: string };

/** Undefined when what it changes is gone, such as a draft someone deleted. */
export function changeDrafts(
    { drafts, pickedId }: SemesterDrafts,
    change: DraftChange
): SemesterDrafts | undefined {
    if (change.type === 'add') {
        return withPick([...drafts, change.draft], pickedId);
    }
    const draft = drafts.find(({ id }) => id === change.draftId);
    if (!draft) return undefined;
    const withDraft = (changes: Partial<SemesterDraft>) =>
        withPick(
            drafts.map((one) => (one === draft ? { ...one, ...changes } : one)),
            pickedId
        );

    switch (change.type) {
        case 'rename':
            return withDraft({ name: change.name });
        case 'delete':
            return withPick(
                drafts.filter((one) => one !== draft),
                pickedId === draft.id ? undefined : pickedId
            );
        case 'pick':
            if (change.isPicked) return withPick(drafts, draft.id);
            return withPick(
                drafts,
                pickedId === draft.id ? undefined : pickedId
            );
        case 'addClass':
            return withDraft({ classes: [...draft.classes, change.added] });
        case 'changeClass':
            return draft.classes.some(({ id }) => id === change.classId)
                ? withDraft({
                      classes: draft.classes.map((one) =>
                          one.id === change.classId
                              ? { ...one, ...change.to }
                              : one
                      ),
                  })
                : undefined;
        case 'removeClass':
            return withDraft({
                classes: draft.classes.filter(
                    ({ id }) => id !== change.classId
                ),
            });
    }
}

const withPick = (
    drafts: ReadonlyArray<SemesterDraft>,
    pickedId: string | undefined
): SemesterDrafts => ({ drafts, ...(pickedId && { pickedId }) });

/** The grades in words like "Grades 6 to 12". Undefined for anything less plain, since a bare "6 to 12" may be ages. */
export function gradesFor(
    audience: string
): { start: number; end: number } | undefined {
    const [, first, last = first] =
        /^grades?\s+(k|\d{1,2})(?:\s*(?:to|-|–)\s*(k|\d{1,2}))?$/i.exec(
            audience.trim()
        ) ?? [];
    if (!first) return undefined;
    const [start, end] = [first, last].map((grade) =>
        grade.toLowerCase() === 'k' ? 0 : Number(grade)
    );
    return start <= end && end <= 12 ? { start, end } : undefined;
}
