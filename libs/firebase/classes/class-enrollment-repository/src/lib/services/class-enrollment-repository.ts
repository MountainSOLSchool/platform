import { ClassEnrollmentDbo } from '../models/db/class-enrollment.dbo';
import { DatabaseUtility } from '@sol/firebase/database';
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { SemesterEnrollment } from '@sol/classes/domain';

/** Longer than a refund can take, in case one stopped halfway. */
const REFUND_TAKES_MS = 2 * 60 * 1000;

export const isRefundUnderWay = ({
    refundStartedAt,
}: Pick<ClassEnrollmentDbo, 'refundStartedAt'>): boolean =>
    !!refundStartedAt &&
    Date.now() - Date.parse(refundStartedAt) < REFUND_TAKES_MS;

export class ClassEnrollmentRepository {
    static async create(enrollment: ClassEnrollmentDbo): Promise<string> {
        const { id } = await this.database
            .collection('enrollment')
            .add({ ...enrollment, timestamp: new Date() });
        return id;
    }

    static async markClassesSaved(enrollmentId: string): Promise<void> {
        await this.database
            .collection('enrollment')
            .doc(enrollmentId)
            .update({ areClassesSaved: true });
    }

    private static get database(): Firestore {
        return DatabaseUtility.getDatabase();
    }

    /** A student's completed enrollments, newest first. */
    static async getEnrolledByStudentId(
        studentId: string
    ): Promise<Array<ClassEnrollmentDbo>> {
        const { docs } = await this.database
            .collection('enrollment')
            .where('studentId', '==', studentId)
            .where('status', '==', 'enrolled')
            .orderBy('timestamp', 'desc')
            .get();
        return docs.map((doc) => doc.data() as ClassEnrollmentDbo);
    }

    static async getById(
        enrollmentId: string
    ): Promise<(ClassEnrollmentDbo & { id: string }) | null> {
        const doc = await this.database
            .collection('enrollment')
            .doc(enrollmentId)
            .get();
        if (!doc.exists) {
            return null;
        }
        const enrollment = doc.data() as ClassEnrollmentDbo;
        return {
            ...enrollment,
            // Missing on some enrollments from 2024 and early 2025.
            additionalOptionIdsByClassId:
                enrollment.additionalOptionIdsByClassId ?? {},
            id: doc.id,
        };
    }

    static async getAddendumsByOriginalId(
        originalEnrollmentId: string
    ): Promise<Array<ClassEnrollmentDbo>> {
        const snapshot = await this.database
            .collection('enrollment')
            .where('originalEnrollmentId', '==', originalEnrollmentId)
            .where('status', '==', 'enrolled')
            .get();
        return snapshot.docs.map((doc) => ({
            ...(doc.data() as ClassEnrollmentDbo),
            id: doc.id,
        }));
    }

    /**
     * Whether this call may refund it. Two at once would refund twice, since a
     * shared payment has enough left on it to allow that.
     */
    static async startRefund(enrollmentId: string): Promise<boolean> {
        const ref = this.database.collection('enrollment').doc(enrollmentId);
        return await this.database.runTransaction(async (transaction) => {
            const { status, refundStartedAt } = ((
                await transaction.get(ref)
            ).data() ?? {}) as Partial<ClassEnrollmentDbo>;
            if (
                status !== 'enrolled' ||
                isRefundUnderWay({ refundStartedAt })
            ) {
                return false;
            }
            transaction.update(ref, {
                refundStartedAt: new Date().toISOString(),
            });
            return true;
        });
    }

    static async cancelRefund(enrollmentId: string): Promise<void> {
        await this.database
            .collection('enrollment')
            .doc(enrollmentId)
            .update({ refundStartedAt: FieldValue.delete() });
    }

    /** Whether another child's enrollment was paid for with the same payment. */
    static async isPaymentShared({
        checkoutId,
        transactionId,
    }: ClassEnrollmentDbo): Promise<boolean> {
        if (!checkoutId || !transactionId) return false;
        const { docs } = await this.database
            .collection('enrollment')
            .where('checkoutId', '==', checkoutId)
            .get();
        return (
            docs.filter((doc) => doc.get('transactionId') === transactionId)
                .length > 1
        );
    }

    static async revoke(
        enrollmentId: string,
        refundedAmount: number,
        childAccess: NonNullable<ClassEnrollmentDbo['childAccess']>
    ): Promise<void> {
        await this.database
            .collection('enrollment')
            .doc(enrollmentId)
            .update({
                status: 'revoked',
                childAccess,
                refundedAmount: FieldValue.increment(refundedAmount),
                refundStartedAt: FieldValue.delete(),
            });
    }

    static async revokeClasses(
        enrollmentId: string,
        { finalCost, paidAmount = finalCost, check }: ClassEnrollmentDbo,
        refundedAmount: number,
        remaining: Pick<ClassEnrollmentDbo, 'additionalOptionIdsByClassId'> & {
            classes: Array<{ id: string; semesterId: string }>;
        }
    ): Promise<void> {
        await this.database
            .collection('enrollment')
            .doc(enrollmentId)
            .update({
                ...remaining,
                finalCost: Math.round((finalCost - refundedAmount) * 100) / 100,
                // Before a check arrives they only owe less.
                ...(!isUnpaid(check) && {
                    paidAmount,
                    refundedAmount: FieldValue.increment(refundedAmount),
                }),
                refundStartedAt: FieldValue.delete(),
            });
    }

    /**
     * Every completed enrollment since the given date, for building
     * time-windowed contact audiences ("families from the last two years").
     */
    static async getEnrolledSince(cutoff: Date): Promise<
        Array<
            Pick<
                ClassEnrollmentDbo,
                'studentId' | 'studentName' | 'contactEmail'
            > & {
                /** Missing on old ones. */
                classes?: Array<{ id: string; semesterId: string }>;
            }
        >
    > {
        const snapshot = await this.database
            .collection('enrollment')
            .where('status', '==', 'enrolled')
            .where('timestamp', '>=', cutoff)
            .select('studentId', 'studentName', 'contactEmail', 'classes')
            .get();

        return snapshot.docs.map((doc) => doc.data() as ClassEnrollmentDbo);
    }

    static async getCurrentSemesterEnrollments(): Promise<
        Array<SemesterEnrollment>
    > {
        const snapshot = await this.database
            .collection('enrollment')
            .where('status', 'in', ['enrolled', 'revoked'])
            .get();
        return await Promise.all(
            snapshot.docs.map(async (doc) => {
                const dbo = doc.data();
                return {
                    id: doc.id,
                    studentName: dbo.studentName,
                    studentId: dbo.studentId,
                    finalCost: dbo.finalCost,
                    classIds: dbo.classIds,
                    classes: dbo.classes,
                    transactionId: dbo.transactionId,
                    ...checkOf(dbo as ClassEnrollmentDbo),
                    checkoutId: dbo.checkoutId,
                    timestamp: dbo.timestamp,
                    discounts: dbo.discounts,
                    status: dbo.status,
                    enrollmentType: dbo.enrollmentType,
                    originalEnrollmentId: dbo.originalEnrollmentId,
                    additionalOptionIdsByClassId:
                        dbo.additionalOptionIdsByClassId,
                };
            })
        );
    }

    static async getEnrollmentsForStudents(
        studentIds: string[]
    ): Promise<Array<SemesterEnrollment>> {
        if (studentIds.length === 0) {
            return [];
        }

        // Firestore 'in' queries are limited to 30 items
        const chunks: string[][] = [];
        for (let i = 0; i < studentIds.length; i += 30) {
            chunks.push(studentIds.slice(i, i + 30));
        }

        const results: SemesterEnrollment[] = [];
        for (const chunk of chunks) {
            const snapshot = await this.database
                .collection('enrollment')
                .where('studentId', 'in', chunk)
                .where('status', '==', 'enrolled')
                .get();

            for (const doc of snapshot.docs) {
                const dbo = doc.data();
                results.push({
                    id: doc.id,
                    studentName: dbo.studentName,
                    studentId: dbo.studentId,
                    finalCost: dbo.finalCost,
                    classIds: dbo.classIds,
                    classes: dbo.classes,
                    transactionId: dbo.transactionId,
                    ...checkOf(dbo as ClassEnrollmentDbo),
                    timestamp: dbo.timestamp,
                    discounts: dbo.discounts,
                    enrollmentType: dbo.enrollmentType,
                    originalEnrollmentId: dbo.originalEnrollmentId,
                    additionalOptionIdsByClassId:
                        dbo.additionalOptionIdsByClassId,
                });
            }
        }

        return results;
    }

    /** Cancelled ones too. Unpaid attempts aren't enrollments. */
    static async getAllOfUser(
        userId: string
    ): Promise<Array<ClassEnrollmentDbo & { id: string }>> {
        const { docs } = await this.database
            .collection('enrollment')
            .where('userId', '==', userId)
            .where('status', 'in', ['enrolled', 'revoked'])
            .get();
        return docs.map((doc) => ({
            ...(doc.data() as ClassEnrollmentDbo),
            id: doc.id,
        }));
    }

    static async getCompletedEnrollmentsOfUser(
        userId: string
    ): Promise<Array<SemesterEnrollment>> {
        // load enrollments from database with userId matching uid
        const snapshot = await this.database
            .collection('enrollment')
            .where('userId', '==', userId)
            .where('status', '==', 'enrolled')
            .get();
        return await Promise.all(
            snapshot.docs.map(async (doc) => {
                const dbo = doc.data();
                return {
                    id: doc.id,
                    studentName: dbo.studentName,
                    studentId: dbo.studentId,
                    finalCost: dbo.finalCost,
                    classIds: dbo.classIds,
                    classes: dbo.classes,
                    transactionId: dbo.transactionId,
                    ...checkOf(dbo as ClassEnrollmentDbo),
                    timestamp: dbo.timestamp,
                    discounts: dbo.discounts,
                    enrollmentType: dbo.enrollmentType,
                    originalEnrollmentId: dbo.originalEnrollmentId,
                    additionalOptionIdsByClassId:
                        dbo.additionalOptionIdsByClassId,
                };
            })
        );
    }
}

const isUnpaid = (check: ClassEnrollmentDbo['check']): boolean =>
    !!check && !check.received;

/** Without who recorded it, since families get this too. */
const checkOf = ({
    check,
}: Pick<ClassEnrollmentDbo, 'check'>): Pick<SemesterEnrollment, 'check'> =>
    check
        ? {
              check: {
                  dueOn: check.dueOn,
                  ...(check.received && { receivedOn: check.received.on }),
              },
          }
        : {};
