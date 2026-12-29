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

export interface SemesterDraft {
    id: string;
    name: string;
    classes: ReadonlyArray<DraftClass & { id: string }>;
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
          added: DraftClass & { id: string };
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
