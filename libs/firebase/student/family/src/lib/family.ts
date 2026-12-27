import type {
    AlsoUpdate,
    Family,
    FamilyChild,
    FamilySection,
} from '@sol/student/domain';
import { readChild } from './child-sections';
import {
    isSameSection,
    SECTION_NAMES,
    SECTIONS,
    StoredStudent,
} from './family-sections';

export interface FamilyView {
    family: Partial<Family>;
    children: Array<FamilyChild>;
}

/**
 * The family's shared details, worked out from the children first.
 *
 * Children's records are the truth: the current enrollment and staff tools
 * change them without knowing about the stored family. The stored copy only
 * settles which version is the family's when children differ, and holds details
 * entered before there are any children.
 */
export function describeFamily(
    stored: Partial<Family>,
    students: Array<StoredStudent>
): FamilyView {
    const family: Partial<Family> = {};
    for (const section of SECTION_NAMES) {
        setSection(family, section, chooseSection(section, stored, students));
    }
    return {
        family,
        children: students.map((student) => ({
            id: student.id,
            firstName: student.first_name ?? '',
            lastName: student.last_name ?? '',
            isNew: false,
            // `FamilyRepository` works these out from other records.
            isReviewDue: false,
            enrolledClassIds: [],
            signedSemesterIds: [],
            completedUnitIds: (student.completed_units ?? []).map(
                (completed) =>
                    'unit' in completed ? completed.unit.id : completed.id
            ),
            different: differences(family, student),
            details: readChild(student, family.guardians),
        })),
    };
}

function chooseSection<S extends FamilySection>(
    section: S,
    stored: Partial<Family>,
    students: Array<StoredStudent>
): Family[S] | undefined {
    const versions = [...students]
        .sort((a, b) => lastReviewed(b).localeCompare(lastReviewed(a)))
        .map((student) => SECTIONS[section].read(student))
        .filter((version) => version !== undefined);
    const storedVersion = stored[section];
    const isStillInUse = versions.some((version) =>
        isSameSection(version, storedVersion)
    );
    return versions.length === 0 || isStillInUse ? storedVersion : versions[0];
}

const lastReviewed = (student: StoredStudent): string =>
    student.last_reviewed_student_info_timestamp ?? '';

function differences(
    family: Partial<Family>,
    student: StoredStudent
): Partial<Family> {
    const different: Partial<Family> = {};
    for (const section of SECTION_NAMES) {
        if (isDifferent(section, family, student)) {
            setSection(different, section, SECTIONS[section].read(student));
        }
    }
    return different;
}

/** A child with nothing filled in is missing the family's details, not different. */
function isDifferent<S extends FamilySection>(
    section: S,
    family: Partial<Family>,
    student: StoredStudent
): boolean {
    const own = SECTIONS[section].read(student);
    return own !== undefined && !isSameSection(own, family[section]);
}

/**
 * The fields to write on each child. A child whose details differ keeps them
 * unless the parent chose to include that child: the difference may be there
 * for a reason, such as who is allowed to pick them up.
 */
export function planStudentUpdates(
    before: Partial<Family>,
    changes: Partial<Family>,
    students: Array<StoredStudent>,
    alsoUpdate: AlsoUpdate
): Array<{ id: string; fields: Partial<StoredStudent> }> {
    return students.flatMap((student) => {
        const fields = Object.assign(
            {},
            ...SECTION_NAMES.map((section) =>
                alsoUpdate[section]?.includes(student.id) ||
                !isDifferent(section, before, student)
                    ? writeSection(section, changes, student)
                    : {}
            )
        ) as Partial<StoredStudent>;
        return Object.keys(fields).length > 0
            ? [{ id: student.id, fields }]
            : [];
    });
}

function writeSection<S extends FamilySection>(
    section: S,
    changes: Partial<Family>,
    student: StoredStudent
) {
    const value = changes[section];
    return value === undefined
        ? {}
        : SECTIONS[section].write(value as Family[S], student);
}

function setSection<S extends FamilySection>(
    family: Partial<Family>,
    section: S,
    value: Family[S] | undefined
): void {
    if (value !== undefined) family[section] = value;
}
