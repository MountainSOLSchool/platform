import {
    fitsGrades,
    missingFirst,
    pathProgress,
    possibleGrades,
    schoolDay,
    semesterOrder,
} from '@sol/classes/domain';
import { ClassEnrollmentRepository } from '@sol/classes/enrollment/repository';
import { DatabaseUtility } from '@sol/firebase/database';
import {
    cutoffForYears,
    resolveAudience,
} from '@sol/firebase/enrollment-functions/contact-audiences';
import { getCurriculum } from '@sol/firebase/enrollment-functions/full-units-and-paths';
import type { StudentDbEntry } from '@sol/student/domain';
import type {
    FullUnitsAndPathsResponse,
    GetInvitationRequest,
    InviteReason,
    PastFamily,
} from '@sol/ts/firebase/api-types';
import type { DocumentReference, Timestamp } from 'firebase-admin/firestore';
import { InvitationRepository } from './invitation-repository';

const PAST_YEARS = 1;
/** What Student Units calls close to finishing, unless staff change it. */
const CLOSE_TO_FINISHING = 2;

const REASONS: ReadonlyArray<InviteReason> = [
    'closeToFinishing',
    'semester',
    'gradeUnknown',
    'noFit',
];

const CHILD_FIELDS = [
    'primary_email',
    'guardians',
    'birth_date',
    'completed_units',
] as const;

interface OfferedClass {
    id: string;
    day: string;
    gradeRangeStart: number;
    gradeRangeEnd: number;
    unitIds: Array<string>;
}

interface Child {
    id: string;
    birthDay: string | undefined;
    learned: ReadonlySet<string>;
}

/** Past families with nobody in the semester yet, and why each is on the list. */
export async function whoToInvite({
    semesterId,
    fromSemesterId,
    classIds,
}: GetInvitationRequest): Promise<Array<PastFamily>> {
    const [recent, enrolled, leftOut, classes, children, latest] =
        await Promise.all([
            resolveAudience(
                fromSemesterId
                    ? { type: 'semester', semesterId: fromSemesterId }
                    : { type: 'recentYears', years: PAST_YEARS },
                false
            ),
            // Either parent may have enrolled the child.
            resolveAudience({ type: 'semester', semesterId }, true),
            InvitationRepository.getLeftOut(),
            getClasses(semesterId, classIds),
            getChildrenByEmail(),
            fromSemesterId ? undefined : getLatestSemesters(),
        ]);
    const curriculum = classes.some(({ unitIds }) => unitIds.length)
        ? await getCurriculum()
        : undefined;
    const enrolledEmails = new Set(enrolled.contacts.map((c) => c.email));

    return recent.contacts
        .filter(({ email }) => !enrolledEmails.has(email))
        .map((contact): PastFamily => {
            const family = children.get(contact.email) ?? [];
            const { fits, neededClassIds, isGradeMissing } = matchClasses(
                family,
                classes,
                curriculum
            );
            const reason: InviteReason = neededClassIds.length
                ? 'closeToFinishing'
                : fits.length
                  ? 'semester'
                  : isGradeMissing
                    ? 'gradeUnknown'
                    : 'noFit';
            const inSemester =
                fromSemesterId ?? latest?.(contact.email, family);
            return {
                ...contact,
                reason,
                ...(reason === 'semester' &&
                    inSemester && { semesterId: inSemester }),
                fits,
                neededClassIds,
                isLeftOut: leftOut.includes(contact.email),
            };
        })
        .sort(
            (a, b) =>
                REASONS.indexOf(a.reason) - REASONS.indexOf(b.reason) ||
                orderOf(b.semesterId) - orderOf(a.semesterId)
        );
}

function matchClasses(
    children: ReadonlyArray<Child>,
    classes: ReadonlyArray<OfferedClass>,
    curriculum: FullUnitsAndPathsResponse | undefined
) {
    const matches = classes.map((aClass) => {
        const answers = children.map((child) => ({
            child,
            isFit: fitsGrades(
                child.birthDay
                    ? possibleGrades(child.birthDay, aClass.day)
                    : undefined,
                aClass
            ),
        }));
        const fitting = answers.filter(({ isFit }) => isFit);
        return {
            id: aClass.id,
            isFit: fitting.length > 0,
            isGradeMissing: answers.some(({ isFit }) => isFit === undefined),
            isNeeded:
                !!curriculum &&
                fitting.some(({ child: { learned } }) =>
                    isNeededToFinish(aClass.unitIds, learned, curriculum)
                ),
        };
    });
    return {
        fits: matches.filter(({ isFit }) => isFit).map(({ id }) => id),
        neededClassIds: matches
            .filter(({ isNeeded }) => isNeeded)
            .map(({ id }) => id),
        // Nothing on record about them at all is unknown too.
        isGradeMissing:
            !children.length || matches.some((match) => match.isGradeMissing),
    };
}

/**
 * Only near the end of a path. Nearly every child still needs some unit, and
 * many units were never recorded, so any wider and it would mean little.
 */
function isNeededToFinish(
    taught: ReadonlyArray<string>,
    learned: ReadonlySet<string>,
    { paths, units }: FullUnitsAndPathsResponse
): boolean {
    const ready = taught.filter(
        (id) => units[id] && !missingFirst(units[id], learned, units).length
    );
    return paths.some((path) => {
        const { left, unitIds, choices } = pathProgress(path, learned, units);
        return (
            left <= CLOSE_TO_FINISHING &&
            [...unitIds, ...choices.flatMap((choice) => choice.unitIds)].some(
                (id) => ready.includes(id)
            )
        );
    });
}

async function getClasses(
    semesterId: string,
    classIds: ReadonlyArray<string>
): Promise<Array<OfferedClass>> {
    const database = DatabaseUtility.getDatabase();
    const docs = await database.getAll(
        ...classIds.map((id) =>
            database.doc(`semesters/${semesterId}/classes/${id}`)
        )
    );
    return docs
        .filter(({ exists }) => exists)
        .map((doc) => {
            const start: Timestamp | undefined = doc.get('start');
            const units: Array<DocumentReference | ''> = doc.get('units') ?? [];
            return {
                id: doc.id,
                day: schoolDay(start?.toMillis() ?? Date.now()),
                gradeRangeStart: doc.get('grade_range_start') ?? 0,
                gradeRangeEnd: doc.get('grade_range_end') ?? 12,
                unitIds: units.flatMap((unit) => (unit ? [unit.id] : [])),
            };
        });
}

/** Every child ever, since a brother or sister from years ago may fit now. */
async function getChildrenByEmail(): Promise<Map<string, Array<Child>>> {
    const { docs } = await DatabaseUtility.getDatabase()
        .collection('students')
        .select(...CHILD_FIELDS)
        .get();
    const byEmail = new Map<string, Array<Child>>();
    for (const doc of docs) {
        const student = doc.data() as Partial<
            Pick<StudentDbEntry, (typeof CHILD_FIELDS)[number]>
        >;
        const child: Child = {
            id: doc.id,
            birthDay: toDay(student.birth_date),
            learned: new Set(
                (student.completed_units ?? []).flatMap((item) =>
                    item ? ['unit' in item ? item.unit.id : item.id] : []
                )
            ),
        };
        const emails = new Set(
            [
                student.primary_email,
                ...(student.guardians ?? []).map(({ email }) => email),
            ].flatMap((email) => (email ? [email.trim().toLowerCase()] : []))
        );
        for (const email of emails) {
            byEmail.set(email, [...(byEmail.get(email) ?? []), child]);
        }
    }
    return byEmail;
}

/** Looks up the latest semester of the past year a family was in. */
async function getLatestSemesters(): Promise<
    (email: string, family: ReadonlyArray<Child>) => string | undefined
> {
    const enrollments = await ClassEnrollmentRepository.getEnrolledSince(
        cutoffForYears(PAST_YEARS)
    );
    return (email, family) =>
        enrollments
            .filter(({ studentId, contactEmail }) =>
                studentId
                    ? family.some(({ id }) => id === studentId)
                    : contactEmail?.trim().toLowerCase() === email
            )
            .flatMap(({ classes = [] }) =>
                classes.map((aClass) => aClass.semesterId)
            )
            .sort((a, b) => orderOf(b) - orderOf(a))[0];
}

const orderOf = (semesterId: string | undefined): number =>
    (semesterId && semesterOrder(semesterId)) || 0;

/** The old enrollment page saved a moment, and some were typed as 9/24/2016. */
function toDay(birthDate: string | undefined): string | undefined {
    const text = String(birthDate ?? '').trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
    const [, month, day, year] =
        /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text) ?? [];
    return year
        ? `${year}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`
        : undefined;
}
