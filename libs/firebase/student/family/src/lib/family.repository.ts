import { DatabaseUtility } from '@sol/firebase/database';
import {
    AlsoUpdate,
    checkChild,
    checkFamily,
    checkSignature,
    ChildDetails,
    Family,
    FamilyChild,
    FamilyProblem,
    FamilyProgress,
    PermissionVersion,
} from '@sol/student/domain';
import { PermissionRepository } from '@sol/student/permissions';
import { FieldValue } from 'firebase-admin/firestore';
import { isDeepStrictEqual } from 'node:util';
import { describeLivesWith, writeChild } from './child-sections';
import {
    type EarlierSignature,
    fingerprintOf,
    semestersStillSigned,
} from './earlier-signature';
import { describeFamily, planStudentUpdates } from './family';
import {
    FAMILY,
    isReviewDue,
    isReviewed,
    isSectionOf,
    markReviewed,
} from './review';
import { isWholeChild, isWholeFamily, newStudent } from './whole';
import { isSameText, StoredStudent } from './family-sections';
import {
    describeProgress,
    expiredScreens,
    isCurrentWording,
    isScreenName,
    packAnswers,
    StoredProgress,
} from './progress';

export interface FamilyView {
    family: Partial<Family>;
    children: Array<FamilyChild>;
    progress: FamilyProgress;
}

export type SaveFamilyResult =
    { saved: FamilyView } | { problems: Array<FamilyProblem> };

/** A child the parent added, kept with the family until they're enrolled. */
interface NewChild {
    id: string;
    details: Partial<ChildDetails>;
    addedAt: string;
}

interface Enrolled {
    firstAt?: Date;
    classIds: Array<string>;
}

interface Stored {
    family: Partial<Family>;
    students: Array<StoredStudent>;
    newChildren: Array<NewChild>;
    progress: StoredProgress;
    /** By student. */
    enrolled: Map<string, Enrolled>;
    /** By child. */
    signed: Map<string, EarlierSignature>;
    /** Only looked up when there's a signature to compare it with. */
    currentWording?: Array<PermissionVersion>;
}

type Transaction = FirebaseFirestore.Transaction;

const MOST_NEW_CHILDREN = 10;
/** More than any family has, and small enough for one document. */
const MOST_UNFINISHED = 30;
const MOST_CLASSES = 60;

/**
 * A family belongs to one account: `families/{uid}`, with the children they've
 * added and where they are in an enrollment beneath it. Callers pass the
 * students that account may manage.
 */
export class FamilyRepository {
    static async get(
        userId: string,
        studentIds: Array<string>
    ): Promise<FamilyView> {
        const stored = await this.database.runTransaction((transaction) =>
            this.load(transaction, userId, studentIds)
        );
        const expired = expiredScreens(stored.progress, new Date());
        if (expired.length > 0) await this.forget(userId, expired);
        return this.describe(stored);
    }

    /** Saves the family and its children together, or nothing at all. */
    static async save(
        userId: string,
        studentIds: Array<string>,
        request: {
            changes: unknown;
            alsoUpdate: AlsoUpdate;
            shown?: Array<string>;
            screen?: string;
        }
    ): Promise<SaveFamilyResult> {
        const { changes, problems } = checkFamily(request.changes);
        if (problems.length > 0) return { problems };

        const saved = await this.database.runTransaction(
            async (transaction) => {
                const stored = await this.load(transaction, userId, studentIds);
                const before = this.describe(stored).family;
                const updates = planStudentUpdates(
                    before,
                    changes,
                    stored.students,
                    request.alsoUpdate
                );
                const family = { ...before, ...changes };

                transaction.set(this.familyRef(userId), {
                    ...family,
                    updatedAt: new Date().toISOString(),
                });
                for (const { id, fields } of updates) {
                    transaction.update(this.studentRef(id), fields);
                }
                return this.describe({
                    ...stored,
                    family,
                    students: stored.students.map((student) => ({
                        ...student,
                        ...updates.find(({ id }) => id === student.id)?.fields,
                    })),
                    progress: this.finish(
                        transaction,
                        userId,
                        stored.progress,
                        request.screen,
                        FAMILY,
                        Object.keys(changes).filter(
                            (section) =>
                                request.shown?.includes(section) ?? true
                        )
                    ),
                });
            }
        );
        return { saved };
    }

    /**
     * Saves one child, or adds one when there's no id. Nothing comes back when
     * the child isn't this family's.
     */
    static async saveChild(
        userId: string,
        studentIds: Array<string>,
        request: { childId?: string; changes: unknown; screen?: string }
    ): Promise<SaveFamilyResult | undefined> {
        const { childId } = request;
        const { changes, problems } = checkChild(
            // A child is nobody without a name and birthday.
            childId
                ? request.changes
                : { basics: {}, ...asObject(request.changes) }
        );
        if (problems.length > 0) return { problems };

        return await this.database.runTransaction(async (transaction) => {
            const stored = await this.load(transaction, userId, studentIds);
            if (!childId) {
                return this.add(transaction, userId, stored, changes);
            }
            const student = stored.students.find(({ id }) => id === childId);
            const newChild = stored.newChildren.find(
                ({ id }) => id === childId
            );
            if (!student && !newChild) return undefined;

            const next = { ...stored };
            if (student) {
                const { guardians } = this.describe(stored).family;
                const fields = writeChild(changes, student, guardians);
                transaction.update(this.studentRef(childId), fields);
                next.students = stored.students.map((other) =>
                    other === student ? { ...student, ...fields } : other
                );
            } else if (newChild) {
                const details = { ...newChild.details, ...changes };
                transaction.update(this.newChildRef(userId, childId), {
                    details,
                });
                next.newChildren = stored.newChildren.map((other) =>
                    other === newChild ? { ...newChild, details } : other
                );
            }
            next.progress = this.finish(
                transaction,
                userId,
                stored.progress,
                request.screen,
                childId,
                Object.keys(changes)
            );
            const signedFor = (view: FamilyView) => {
                const child = view.children.find(({ id }) => id === childId);
                return [child?.details.basics, child?.details.health];
            };
            if (
                next.progress.signature &&
                !isDeepStrictEqual(
                    signedFor(this.describe(stored)),
                    signedFor(this.describe(next))
                )
            ) {
                // Signing says these are correct, so changes need a new one.
                transaction.set(
                    this.progressRef(userId),
                    { signature: FieldValue.delete() },
                    { merge: true }
                );
                next.progress = { ...next.progress, signature: undefined };
            }
            return { saved: this.describe(next) };
        });
    }

    /**
     * One signature on every permission. Nothing comes back when a child isn't
     * this family's.
     */
    static async sign(
        user: { uid: string; email?: string },
        studentIds: Array<string>,
        request: { name: unknown; childIds: unknown; permissions: unknown }
    ): Promise<SaveFamilyResult | undefined> {
        const { name, problems } = checkSignature(request.name);
        const childIds = asList(request.childIds);
        const permissions = asList(request.permissions).map(
            (permission) => asObject(permission) as PermissionVersion
        );

        return await this.database.runTransaction(async (transaction) => {
            const [stored, current] = await Promise.all([
                this.load(transaction, user.uid, studentIds),
                PermissionRepository.getCurrent(transaction),
            ]);
            const view = this.describe({ ...stored, currentWording: current });
            const children = view.children.filter(({ id }) =>
                childIds.includes(id)
            );
            if (
                children.length === 0 ||
                children.length !== new Set(childIds).size
            ) {
                return undefined;
            }
            if (problems.length > 0) return { problems };
            if (!isCurrentWording(permissions, current)) {
                return {
                    problems: [
                        {
                            field: 'permissions',
                            message: 'The wording has changed',
                        },
                    ],
                };
            }
            // Signing says the health details are correct, so they must exist.
            const unanswered = children.flatMap(
                ({ details }) =>
                    checkChild({ health: details.health ?? {} }).problems
            );
            if (unanswered.length > 0) return { problems: unanswered };

            // Tapping twice, or trying again after a lost answer.
            const { signature: existing } = view.progress;
            if (children.every(({ id }) => existing?.childIds.includes(id))) {
                return { saved: view };
            }

            const signature = {
                name,
                signedAt: new Date().toISOString(),
                childIds: children.map(({ id }) => id),
            };
            PermissionRepository.addSignature(
                transaction,
                {
                    ...signature,
                    userId: user.uid,
                    children: children.map(({ id, firstName, lastName }) => ({
                        id,
                        firstName,
                        lastName,
                    })),
                    documents: current,
                },
                user.email
            );
            const progress: StoredProgress = {
                ...stored.progress,
                signature: {
                    ...signature,
                    permissions: current.map(({ id, version }) => ({
                        id,
                        version,
                    })),
                },
            };
            transaction.set(
                this.progressRef(user.uid),
                { signature: progress.signature },
                { mergeFields: ['signature'] }
            );
            return {
                saved: this.describe({
                    ...stored,
                    progress,
                    currentWording: current,
                }),
            };
        });
    }

    /** The family during a checkout. Its changes are part of `transaction`. */
    static async open(
        transaction: Transaction,
        userId: string,
        studentIds: Array<string>
    ) {
        const stored = await this.load(transaction, userId, studentIds);
        const { family, children, progress } = this.describe(stored);
        const childrenIn = (ids: Array<string>) =>
            children.filter(({ id }) => ids.includes(id));
        return {
            contactEmail: family.contact?.email,
            paying: stored.progress.paying,
            has: (ids: Array<string>): boolean =>
                childrenIn(ids).length === ids.length,
            /** Every question answered, by the same rules as each screen. */
            isComplete: (ids: Array<string>): boolean =>
                isWholeFamily(family) &&
                childrenIn(ids).every(({ details }) => isWholeChild(details)),
            /** The two-year review, for those who are due one. */
            isReviewed: (ids: Array<string>): boolean =>
                isReviewed(
                    progress.reviewed,
                    childrenIn(ids)
                        .filter((child) => child.isReviewDue)
                        .map(({ id }) => id)
                ),
            /** Signed now, or earlier for every one of these semesters. */
            isSignedFor: (childId: string, semesterIds: Array<string>) => {
                const [child] = childrenIn([childId]);
                return (
                    !!progress.signature?.childIds.includes(childId) ||
                    semesterIds.every((id) =>
                        child?.signedSemesterIds.includes(id)
                    )
                );
            },
            startPaying: (paying: NonNullable<StoredProgress['paying']>) => {
                transaction.set(
                    this.progressRef(userId),
                    { paying },
                    { merge: true }
                );
            },
            /**
             * Gives new children a student record with the id they already
             * have, which signatures use. Finishes the enrollment in progress,
             * and returns everyone's name.
             */
            enroll: (
                semestersByChild: Record<string, Array<string>>
            ): Record<string, string> => {
                const ids = Object.keys(semestersByChild);
                const going = childrenIn(ids);
                if (going.length !== ids.length) {
                    throw new Error('A child was removed while paying');
                }
                for (const { id, details } of stored.newChildren) {
                    if (!ids.includes(id)) continue;
                    transaction.create(this.studentRef(id), {
                        ...newStudent(family, details),
                        last_reviewed_student_info_timestamp:
                            new Date().toISOString(),
                    });
                    transaction.delete(this.newChildRef(userId, id));
                }
                for (const { id, isReviewDue } of going) {
                    if (!isReviewDue) continue;
                    transaction.update(this.studentRef(id), {
                        last_reviewed_student_info_timestamp:
                            new Date().toISOString(),
                    });
                }
                const { signature } = stored.progress;
                for (const { id, details, signedSemesterIds } of going) {
                    // Reusing an earlier one leaves it as it is.
                    if (
                        !signature ||
                        !progress.signature?.childIds.includes(id)
                    ) {
                        continue;
                    }
                    const earlier: EarlierSignature = {
                        signedAt: signature.signedAt,
                        permissions: signature.permissions,
                        fingerprint: fingerprintOf(details),
                        semesterIds: [
                            ...new Set([
                                ...signedSemesterIds,
                                ...semestersByChild[id],
                            ]),
                        ],
                    };
                    transaction.set(this.signedRef(userId).doc(id), earlier);
                }
                transaction.delete(this.progressRef(userId));
                return Object.fromEntries(
                    going.map(({ id, firstName, lastName }) => [
                        id,
                        `${firstName} ${lastName}`,
                    ])
                );
            },
        };
    }

    static stopPaying(
        batch: FirebaseFirestore.WriteBatch,
        userId: string
    ): void {
        batch.set(
            this.progressRef(userId),
            { paying: FieldValue.delete() },
            { merge: true }
        );
    }

    /** Only children not enrolled yet. False when there's no such child. */
    static async removeNewChild(
        userId: string,
        childId: string
    ): Promise<boolean> {
        return await this.database.runTransaction(async (transaction) => {
            const ref = this.newChildRef(userId, childId);
            const [child, progress] = await transaction.getAll(
                ref,
                this.progressRef(userId)
            );
            if (!child.exists) return false;
            const stored = (progress.data() ?? {}) as StoredProgress;
            const theirs = Object.keys(stored.unfinished ?? {}).filter(
                (screen) => screen.startsWith(`${childId}-`)
            );
            transaction.delete(ref);
            transaction.set(
                this.progressRef(userId),
                {
                    going: (stored.going ?? []).filter((id) => id !== childId),
                    unfinished: withoutScreens(theirs),
                },
                { merge: true }
            );
            return true;
        });
    }

    /** False when the request isn't one the page would make. */
    static async saveProgress(
        userId: string,
        studentIds: Array<string>,
        {
            going,
            taking,
            confirmed,
            unfinished,
        }: {
            going?: unknown;
            taking?: unknown;
            confirmed?: { childId?: unknown; sections?: unknown };
            unfinished?: { screen?: unknown; answers?: unknown };
        }
    ): Promise<boolean> {
        const { screen, answers } = unfinished ?? {};
        const isForgetting = answers === undefined || answers === null;
        const packed = isForgetting ? undefined : packAnswers(answers);
        if (unfinished && !(isScreenName(screen) && (isForgetting || packed))) {
            return false;
        }
        return await this.database.runTransaction(async (transaction) => {
            const stored = await this.load(transaction, userId, studentIds);
            const changes: FirebaseFirestore.DocumentData = {};
            const childIds = [
                ...studentIds,
                ...stored.newChildren.map(({ id }) => id),
            ];
            if (taking !== undefined) {
                const classes = Object.entries(asObject(taking));
                if (
                    classes.length > MOST_CLASSES ||
                    !classes.every(
                        ([classId, ids]) =>
                            isScreenName(classId) &&
                            Array.isArray(ids) &&
                            ids.every((id) => childIds.includes(id))
                    )
                ) {
                    return false;
                }
            }
            if (confirmed !== undefined) {
                const { childId, sections } = asObject(confirmed) as {
                    childId?: string;
                    sections?: unknown;
                };
                const owner = childId ?? FAMILY;
                if (
                    !(owner === FAMILY || childIds.includes(owner)) ||
                    !Array.isArray(sections) ||
                    !sections.every((section) => isSectionOf(owner, section))
                ) {
                    return false;
                }
                Object.assign(
                    changes,
                    markReviewed(owner, sections, new Date())
                );
            }
            if (going !== undefined) {
                if (
                    !Array.isArray(going) ||
                    !going.every((id) => childIds.includes(id))
                ) {
                    return false;
                }
                changes['going'] = Array.from(new Set(going));
            }
            if (isScreenName(screen)) {
                const kept = stored.progress.unfinished ?? {};
                if (
                    packed &&
                    !(screen in kept) &&
                    Object.keys(kept).length >= MOST_UNFINISHED
                ) {
                    return false;
                }
                changes['unfinished'] = packed
                    ? {
                          [screen]: {
                              answers: packed,
                              savedAt: new Date().toISOString(),
                          },
                      }
                    : withoutScreens([screen]);
            }
            if (Object.keys(changes).length > 0) {
                transaction.set(this.progressRef(userId), changes, {
                    merge: true,
                });
            }
            if (taking !== undefined) {
                transaction.set(
                    this.progressRef(userId),
                    { taking },
                    { mergeFields: ['taking'] }
                );
            }
            return true;
        });
    }

    /** Adding a child who's already here selects them instead. */
    private static add(
        transaction: Transaction,
        userId: string,
        stored: Stored,
        changes: Partial<ChildDetails>
    ): SaveFamilyResult {
        const { basics } = changes;
        const known = this.describe(stored).children.find(
            ({ firstName, lastName, details }) =>
                isSameText(firstName, basics?.firstName) &&
                isSameText(lastName, basics?.lastName) &&
                details.basics?.birthDate === basics?.birthDate
        );
        if (!known && stored.newChildren.length >= MOST_NEW_CHILDREN) {
            return {
                problems: [
                    {
                        field: 'basics.firstName',
                        message: `Add ${MOST_NEW_CHILDREN} children or fewer`,
                    },
                ],
            };
        }
        const child: NewChild = {
            id: known?.id ?? this.newChildrenRef(userId).doc().id,
            details: changes,
            addedAt: new Date().toISOString(),
        };
        const going = Array.from(
            new Set([...(stored.progress.going ?? []), child.id])
        );
        if (!known) {
            const { id, ...fields } = child;
            transaction.set(this.newChildRef(userId, id), fields);
        }
        transaction.set(this.progressRef(userId), { going }, { merge: true });
        return {
            saved: this.describe({
                ...stored,
                newChildren: known
                    ? stored.newChildren
                    : [...stored.newChildren, child],
                progress: { ...stored.progress, going },
            }),
        };
    }

    private static describe(stored: Stored): FamilyView {
        const { family, children } = describeFamily(
            stored.family,
            stored.students
        );
        const now = new Date();
        const all = [
            ...children.map((child) => ({
                ...child,
                isReviewDue: isReviewDue(
                    stored.students.find(({ id }) => id === child.id) ?? {
                        id: child.id,
                    },
                    stored.enrolled.get(child.id)?.firstAt,
                    now
                ),
                enrolledClassIds: stored.enrolled.get(child.id)?.classIds ?? [],
                signedSemesterIds: semestersStillSigned(
                    stored.signed.get(child.id),
                    child.details,
                    stored.currentWording ?? []
                ),
            })),
            ...[...stored.newChildren]
                .sort((a, b) => a.addedAt.localeCompare(b.addedAt))
                .map(({ id, details }): FamilyChild => {
                    const livesWith = describeLivesWith(
                        details.livesWith,
                        family.guardians
                    );
                    const { livesWith: _, ...others } = details;
                    return {
                        id,
                        firstName: details.basics?.firstName ?? '',
                        lastName: details.basics?.lastName ?? '',
                        isNew: true,
                        isReviewDue: false,
                        enrolledClassIds: [],
                        signedSemesterIds: [],
                        different: {},
                        details: { ...others, ...(livesWith && { livesWith }) },
                    };
                }),
        ];
        return {
            family,
            children: all,
            progress: describeProgress(
                stored.progress,
                all.map(({ id }) => id),
                now,
                stored.currentWording
            ),
        };
    }

    private static async load(
        transaction: Transaction,
        userId: string,
        studentIds: Array<string>
    ): Promise<Stored> {
        const [
            [family, progress, ...students],
            newChildren,
            signatures,
            enrollments,
        ] = await Promise.all([
            transaction.getAll(
                this.familyRef(userId),
                this.progressRef(userId),
                ...studentIds.map((id) => this.studentRef(id))
            ),
            transaction.get(this.newChildrenRef(userId)),
            transaction.get(this.signedRef(userId)),
            transaction.get(
                this.database
                    .collection('enrollment')
                    .where('userId', '==', userId)
                    .where('status', '==', 'enrolled')
            ),
        ]);
        const storedProgress = (progress.data() ?? {}) as StoredProgress;
        const signed = new Map(
            signatures.docs.map((doc) => [
                doc.id,
                doc.data() as EarlierSignature,
            ])
        );
        return {
            signed,
            enrolled: describeEnrollments(enrollments.docs),
            family: (family.data() ?? {}) as Partial<Family>,
            progress: storedProgress,
            ...((storedProgress.signature || signed.size > 0) && {
                currentWording:
                    await PermissionRepository.getCurrent(transaction),
            }),
            students: students
                .filter((student) => student.exists)
                .map((student) => ({ ...student.data(), id: student.id })),
            newChildren: newChildren.docs.map(
                (child) => ({ ...child.data(), id: child.id }) as NewChild
            ),
        };
    }

    /**
     * A saved screen has no unfinished answers left, and the parent has now
     * gone through its sections.
     */
    private static finish(
        transaction: Transaction,
        userId: string,
        progress: StoredProgress,
        screen: string | undefined,
        owner: string,
        sections: Array<string>
    ): StoredProgress {
        const { reviewed } = markReviewed(owner, sections, new Date());
        const isUnfinished =
            isScreenName(screen) && !!progress.unfinished?.[screen];
        transaction.set(
            this.progressRef(userId),
            {
                reviewed,
                ...(isUnfinished && { unfinished: withoutScreens([screen]) }),
            },
            { merge: true }
        );
        const { [screen ?? '']: _, ...unfinished } = progress.unfinished ?? {};
        return {
            ...progress,
            reviewed: {
                ...progress.reviewed,
                [owner]: { ...progress.reviewed?.[owner], ...reviewed[owner] },
            },
            unfinished,
        };
    }

    private static async forget(
        userId: string,
        screens: Array<string>
    ): Promise<void> {
        await this.progressRef(userId).set(
            { unfinished: withoutScreens(screens) },
            { merge: true }
        );
    }

    private static familyRef(userId: string) {
        return this.database.collection('families').doc(userId);
    }

    private static newChildrenRef(userId: string) {
        return this.familyRef(userId).collection('children');
    }

    private static newChildRef(userId: string, childId: string) {
        return this.newChildrenRef(userId).doc(childId);
    }

    private static progressRef(userId: string) {
        return this.familyRef(userId).collection('progress').doc('current');
    }

    private static signedRef(userId: string) {
        return this.familyRef(userId).collection('signed');
    }

    private static studentRef(id: string) {
        return this.database.collection('students').doc(id);
    }

    private static get database() {
        return DatabaseUtility.getDatabase();
    }
}

const withoutScreens = (screens: Array<string>) =>
    Object.fromEntries(screens.map((screen) => [screen, FieldValue.delete()]));

const asObject = (value: unknown): object =>
    value && typeof value === 'object' ? value : {};

const asList = (value: unknown): Array<unknown> =>
    Array.isArray(value) ? value : [];

function describeEnrollments(
    docs: Array<FirebaseFirestore.QueryDocumentSnapshot>
): Map<string, Enrolled> {
    const enrolled = new Map<string, Enrolled>();
    for (const doc of docs) {
        const { studentId, timestamp, classes = [] } = doc.data();
        const at: Date | undefined = timestamp?.toDate?.();
        const { firstAt, classIds } = enrolled.get(studentId) ?? {
            classIds: [],
        };
        enrolled.set(studentId, {
            firstAt: at && (!firstAt || at < firstAt) ? at : firstAt,
            classIds: [
                ...classIds,
                ...classes.map(({ id }: { id: string }) => id),
            ],
        });
    }
    return enrolled;
}
