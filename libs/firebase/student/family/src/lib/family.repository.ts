import { DatabaseUtility } from '@sol/firebase/database';
import {
    AlsoUpdate,
    checkChild,
    checkFamily,
    ChildDetails,
    Family,
    FamilyChild,
    FamilyProblem,
    FamilyProgress,
} from '@sol/student/domain';
import { FieldValue } from 'firebase-admin/firestore';
import { describeLivesWith, writeChild } from './child-sections';
import { describeFamily, planStudentUpdates } from './family';
import { isSameText, StoredStudent } from './family-sections';
import {
    describeProgress,
    expiredScreens,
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

interface Stored {
    family: Partial<Family>;
    students: Array<StoredStudent>;
    newChildren: Array<NewChild>;
    progress: StoredProgress;
}

type Transaction = FirebaseFirestore.Transaction;

const MOST_NEW_CHILDREN = 10;
/** More than any family has, and small enough for one document. */
const MOST_UNFINISHED = 30;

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
                        request.screen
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
                request.screen
            );
            return { saved: this.describe(next) };
        });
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
            unfinished,
        }: {
            going?: unknown;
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
            if (going !== undefined) {
                const childIds = [
                    ...studentIds,
                    ...stored.newChildren.map(({ id }) => id),
                ];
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
        const all = [
            ...children,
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
                new Date()
            ),
        };
    }

    private static async load(
        transaction: Transaction,
        userId: string,
        studentIds: Array<string>
    ): Promise<Stored> {
        const [[family, progress, ...students], newChildren] =
            await Promise.all([
                transaction.getAll(
                    this.familyRef(userId),
                    this.progressRef(userId),
                    ...studentIds.map((id) => this.studentRef(id))
                ),
                transaction.get(this.newChildrenRef(userId)),
            ]);
        return {
            family: (family.data() ?? {}) as Partial<Family>,
            progress: (progress.data() ?? {}) as StoredProgress,
            students: students
                .filter((student) => student.exists)
                .map((student) => ({ ...student.data(), id: student.id })),
            newChildren: newChildren.docs.map(
                (child) => ({ ...child.data(), id: child.id }) as NewChild
            ),
        };
    }

    /** A saved screen has no unfinished answers left. */
    private static finish(
        transaction: Transaction,
        userId: string,
        progress: StoredProgress,
        screen: string | undefined
    ): StoredProgress {
        if (!isScreenName(screen) || !progress.unfinished?.[screen]) {
            return progress;
        }
        transaction.set(
            this.progressRef(userId),
            { unfinished: withoutScreens([screen]) },
            { merge: true }
        );
        const { [screen]: _, ...unfinished } = progress.unfinished;
        return { ...progress, unfinished };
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
