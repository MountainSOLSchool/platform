import { Enrollment, StudentForm } from '@sol/student/domain';

type Student = Partial<StudentForm>;

/**
 * What the autosave stores: the enrollment, plus the existing student as the
 * server last returned it. Comparing the two shows which fields the parent
 * edited, so a resumed draft can keep those and refresh the rest.
 */
export type EnrollmentDraft = Partial<Enrollment> & {
    studentBeforeEdits?: Student;
};

/**
 * Apply a saved draft on top of the current enrollment. What the parent did in
 * this session wins: classes are chosen before signing in, and a student can be
 * chosen before a slow draft lookup finishes. Neither may be swapped for older
 * answers afterwards.
 */
export function applyDraft<T extends Enrollment>(
    current: T,
    draft: EnrollmentDraft
): T {
    const saved = Object.fromEntries(
        Object.entries(draft).filter(
            ([key, value]) =>
                key !== 'studentBeforeEdits' && value !== undefined
        )
    );
    const picked =
        current.selectedClasses.length > 0
            ? {
                  selectedClasses: current.selectedClasses,
                  userCostsToSelectedClassIds:
                      current.userCostsToSelectedClassIds,
                  additionalOptionIdsByClassId:
                      current.additionalOptionIdsByClassId,
              }
            : {};
    const chosen =
        current.isStudentNew !== undefined
            ? {
                  isStudentNew: current.isStudentNew,
                  student: current.student,
                  releaseSignatures: current.releaseSignatures,
              }
            : {};
    return { ...current, ...saved, ...picked, ...chosen };
}

/**
 * Re-apply a draft's edits to a freshly loaded student. Without a matching
 * `studentBeforeEdits` (drafts saved before it existed) edits can't be told
 * apart from outdated values, so the server's copy is used as is.
 */
export function reapplyStudentEdits(
    fromServer: Student,
    draft: EnrollmentDraft | undefined
): Student {
    const edited = draft?.student;
    const before = draft?.studentBeforeEdits;
    if (
        !edited ||
        !before ||
        edited.id !== fromServer.id ||
        before.id !== fromServer.id
    ) {
        return fromServer;
    }
    const edits = Object.fromEntries(
        Object.entries(edited).filter(
            ([key, value]) =>
                JSON.stringify(value) !==
                JSON.stringify(before[key as keyof StudentForm])
        )
    );
    return { ...fromServer, ...edits };
}
