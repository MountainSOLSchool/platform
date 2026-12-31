import {
    changeDrafts,
    semesterOrder,
    type DraftChange,
    type DraftClass,
    type SemesterDraft,
    type SemesterDrafts,
} from '@sol/classes/domain';
import { DatabaseUtility } from '@sol/firebase/database';
import { Functions, Role } from '@sol/firebase/functions';
import {
    LONGEST_DRAFT_TEXT,
    MOST_DRAFT_CLASSES,
    MOST_DRAFTS,
    TEACHING_DAYS,
    type SemesterDraftsRequest,
    type SemesterDraftsResponse,
} from '@sol/ts/firebase/api-types';

const MOST_SEMESTERS = 8;
const MOST_UNITS = 30;

/**
 * The drafts staff are planning each semester from. Changes one when asked to.
 * Holds no student details: the page works out who each class helps.
 */
export const semesterDrafts = Functions.endpoint
    .restrictedToRoles(Role.Admin)
    .handle<SemesterDraftsRequest | undefined>(async (request, response) => {
        const { semesterIds, change } = request.body.data ?? {};
        if (
            !Array.isArray(semesterIds) ||
            !semesterIds.length ||
            semesterIds.length > MOST_SEMESTERS ||
            !semesterIds.every(isSemester) ||
            (change !== undefined &&
                !(isSemester(change?.semesterId) && isChange(change)))
        ) {
            response.status(400).send();
            return;
        }

        const db = DatabaseUtility.getDatabase();
        const drafts = db.collection('semester_drafts');
        if (change) {
            const stored = drafts.doc(change.semesterId);
            // So two admins changing a draft at once both keep their changes.
            const isSaved = await db.runTransaction(async (transaction) => {
                const changed = changeDrafts(
                    toDrafts(await transaction.get(stored)),
                    change
                );
                if (!changed || !fits(changed)) return false;
                transaction.set(stored, changed);
                return true;
            });
            if (!isSaved) {
                response.status(409).send();
                return;
            }
        }

        const found = await db.getAll(
            ...semesterIds.map((id) => drafts.doc(id))
        );
        const answer: SemesterDraftsResponse = {
            semesters: Object.fromEntries(
                found.map((semester) => [semester.id, toDrafts(semester)])
            ),
        };
        response.send(answer);
    });

const toDrafts = (stored: {
    data(): Partial<SemesterDrafts> | undefined;
}): SemesterDrafts => ({ drafts: [], ...stored.data() });

const isSemester = (id: unknown): boolean =>
    typeof id === 'string' && semesterOrder(id) !== undefined;

const isId = (id: unknown): boolean =>
    typeof id === 'string' && /^[\w-]{1,100}$/.test(id);

const isText = (text: unknown): boolean =>
    typeof text === 'string' && text.length <= LONGEST_DRAFT_TEXT;

const isName = (name: unknown): boolean =>
    isText(name) && !!(name as string).trim();

const isUnits = (units: unknown): boolean =>
    Array.isArray(units) &&
    units.length <= MOST_UNITS &&
    units.every(isId) &&
    new Set(units).size === units.length;

const FIELDS: Record<keyof DraftClass, (value: unknown) => boolean> = {
    title: isText,
    unitIds: isUnits,
    teacherId: (id) => id === '' || isId(id),
    day: (day) => day === '' || TEACHING_DAYS.some((one) => one === day),
    audience: isText,
    isAgreed: (is) => typeof is === 'boolean',
    isOut: (is) => typeof is === 'boolean',
};

const isObject = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/** Some of a class's fields, and nothing else. */
const areFields = (fields: unknown): boolean =>
    isObject(fields) &&
    Object.entries(fields).every(
        ([field, value]) =>
            Object.hasOwn(FIELDS, field) &&
            FIELDS[field as keyof DraftClass](value)
    );

const isClass = (one: unknown): boolean => {
    if (!isObject(one)) return false;
    // A copied draft keeps track of the classes already made.
    const { id, madeId, ...fields } = one;
    return (
        isId(id) &&
        (madeId === undefined || isId(madeId)) &&
        areFields(fields) &&
        Object.keys(FIELDS).every((field) => field in fields)
    );
};

const isDraft = (draft: unknown): boolean =>
    isObject(draft) &&
    Object.keys(draft).length === 3 &&
    isId(draft['id']) &&
    isName(draft['name']) &&
    Array.isArray(draft['classes']) &&
    draft['classes'].every(isClass);

function isChange(change: DraftChange): boolean {
    if (change.type === 'add') return isDraft(change.draft);
    if (!isId(change.draftId)) return false;
    switch (change.type) {
        case 'rename':
            return isName(change.name);
        case 'delete':
            return true;
        case 'pick':
            return typeof change.isPicked === 'boolean';
        case 'addClass':
            return isClass(change.added);
        case 'changeClass':
            return isId(change.classId) && areFields(change.to);
        case 'removeClass':
            return isId(change.classId);
        default:
            return false;
    }
}

const areDifferent = (all: ReadonlyArray<{ id: string }>): boolean =>
    new Set(all.map(({ id }) => id)).size === all.length;

const fits = ({ drafts }: SemesterDrafts): boolean =>
    drafts.length <= MOST_DRAFTS &&
    areDifferent(drafts) &&
    drafts.every(
        ({ classes }: SemesterDraft) =>
            classes.length <= MOST_DRAFT_CLASSES && areDifferent(classes)
    );
