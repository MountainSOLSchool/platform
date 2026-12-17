import { Functions, Role } from '@sol/firebase/functions';
import { DatabaseUtility } from '@sol/firebase/database';
import {
    Braintree,
    type BraintreeTransactionStatus,
} from '@sol/payments/braintree';
import {
    FinanceOverrideRepository,
    PaymentCategoryRepository,
} from '@sol/firebase/payments';
import { SystemPaymentCategory } from '@sol/payments/domain';
import type {
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
    PaymentCategory,
} from '@sol/ts/firebase/api-types';
import { NOT_IN_BRAINTREE } from '@sol/ts/firebase/api-types';
import type { DocumentData, Timestamp } from 'firebase-admin/firestore';

const MAX_RANGE_DAYS = 400;

type Row = Omit<
    FinanceTransaction,
    'categoryName' | 'categoryOverridden' | 'braintreeStatus' | 'refundedAmount'
>;

const toIso = (value: unknown): string =>
    (value as Timestamp | undefined)?.toDate?.().toISOString() ?? '';

const SOURCE_LABELS: Record<string, string> = {
    payment_page: 'Make Payment',
    donation_page: 'Donation page',
    medic_signup: 'Medic sign-up',
};

function fromPayment(id: string, d: DocumentData): Row | undefined {
    if (d['status'] !== 'completed' && d['status'] !== 'refunded') {
        return undefined;
    }
    const inferred =
        d['paymentType'] === 'donation'
            ? SystemPaymentCategory.Donation
            : d['source'] === 'medic_signup'
              ? SystemPaymentCategory.MedicalClass
              : '';
    return {
        id: `payment/${id}`,
        source: 'payment',
        sourceLabel: SOURCE_LABELS[d['source']] ?? 'Payment',
        date: toIso(d['completedAt'] ?? d['timestamp']),
        amount: Number(d['amount'] ?? 0),
        categoryId: d['categoryId'] ?? inferred,
        method: d['paymentMethod'] === 'venmo' ? 'venmo' : 'card',
        status: d['status'],
        payerName: d['payerName'] ?? '',
        payerEmail: d['payerEmail'] ?? '',
        details: d['purpose'] === 'medic_class' ? '' : (d['purpose'] ?? ''),
        invoiceNumber: d['invoiceNumber'] || undefined,
        transactionId: d['transactionId'] ?? '',
    };
}

function fromVenmoDonation(id: string, d: DocumentData): Row | undefined {
    if (d['status'] !== 'completed' && d['status'] !== 'refunded') {
        return undefined;
    }
    return {
        id: `donation_venmo/${id}`,
        source: 'donation_venmo',
        sourceLabel: 'Venmo donation page',
        date: toIso(d['completedAt'] ?? d['timestamp']),
        amount: Number(d['amount'] ?? 0),
        categoryId: d['categoryId'] ?? SystemPaymentCategory.Donation,
        method: 'venmo',
        status: d['status'],
        payerName: '',
        payerEmail: '',
        details: d['purpose'] ?? '',
        transactionId: d['transactionId'] ?? '',
    };
}

function fromEnrollment(id: string, d: DocumentData): Row | undefined {
    const paid =
        (d['status'] === 'enrolled' || d['status'] === 'revoked') &&
        Number(d['finalCost']) > 0 &&
        !!d['transactionId'];
    if (!paid) {
        return undefined;
    }
    return {
        id: `enrollment/${id}`,
        source: 'enrollment',
        sourceLabel:
            d['enrollmentType'] === 'addendum'
                ? 'Class enrollment (add-on)'
                : 'Class enrollment',
        date: toIso(d['timestamp']),
        amount: Number(d['finalCost']),
        categoryId: SystemPaymentCategory.Tuition,
        method: 'unknown',
        status: d['status'],
        payerName: '',
        payerEmail: d['contactEmail'] ?? '',
        details: d['studentName'] ? `Student: ${d['studentName']}` : '',
        transactionId: d['transactionId'],
    };
}

/** Primary contact name per student, for enrollments Braintree has no name for. */
async function contactNames(
    studentIds: string[]
): Promise<Map<string, string>> {
    const ids = [...new Set(studentIds)];
    if (!ids.length) {
        return new Map();
    }
    const db = DatabaseUtility.getDatabase();
    const docs = await db.getAll(
        ...ids.map((id) => db.collection('students').doc(id)),
        { fieldMask: ['primary_first_name', 'primary_last_name'] }
    );
    return new Map(
        docs.map((doc) => [
            doc.id,
            [doc.get('primary_first_name'), doc.get('primary_last_name')]
                .filter(Boolean)
                .join(' '),
        ])
    );
}

async function queryRange(
    collection: string,
    from: Date,
    to: Date
): Promise<Array<{ id: string; data: DocumentData }>> {
    const snapshot = await DatabaseUtility.getDatabase()
        .collection(collection)
        .where('timestamp', '>=', from)
        .where('timestamp', '<=', to)
        .get();
    return snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() }));
}

export const getFinanceTransactions = Functions.endpoint
    .usingSecrets(...Braintree.SECRET_NAMES)
    .usingStrings(...Braintree.STRING_NAMES)
    .restrictedToRoles(Role.Finance)
    .handle<GetFinanceTransactionsRequest>(
        async (request, response, secrets, strings) => {
            const from = new Date(request.body.data?.from ?? '');
            const to = new Date(request.body.data?.to ?? '');
            const days = (to.getTime() - from.getTime()) / 86_400_000;
            if (isNaN(days) || days < 0 || days > MAX_RANGE_DAYS) {
                response.status(400).send({
                    error: `Choose a date range of up to ${MAX_RANGE_DAYS} days.`,
                });
                return;
            }

            const [payments, venmoDonations, enrollments, categories] =
                await Promise.all([
                    queryRange('payments', from, to),
                    queryRange('donations', from, to),
                    queryRange('enrollment', from, to),
                    PaymentCategoryRepository.getAll(),
                ]);

            const rows: Row[] = [
                ...payments.map((r) => fromPayment(r.id, r.data)),
                ...venmoDonations.map((r) => fromVenmoDonation(r.id, r.data)),
                ...enrollments.map((r) => fromEnrollment(r.id, r.data)),
            ].filter((r): r is Row => !!r);

            const overrides =
                await FinanceOverrideRepository.getCategoryOverrides(
                    rows.map((r) => r.id)
                );

            let braintreeStatusLoaded = true;
            let statuses = new Map<string, BraintreeTransactionStatus>();
            try {
                statuses = await new Braintree(
                    secrets,
                    strings
                ).getTransactionStatuses(
                    rows.map((r) => r.transactionId).filter(Boolean)
                );
                // The emulator mocks Braintree unless the sandbox tier is on.
                braintreeStatusLoaded =
                    process.env['FUNCTIONS_EMULATOR'] !== 'true' ||
                    process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] === 'true';
            } catch (error) {
                console.error('Braintree status lookup failed:', error);
                braintreeStatusLoaded = false;
            }

            const studentIdByRow = new Map<string, string>(
                enrollments
                    .filter((r) => r.data['studentId'])
                    .map((r) => [`enrollment/${r.id}`, r.data['studentId']])
            );
            const contacts = await contactNames([...studentIdByRow.values()]);

            const byId = new Map<string, PaymentCategory>(
                categories.map((c) => [c.id, c])
            );
            const transactions: FinanceTransaction[] = rows
                .map((row) => {
                    const override = overrides.get(row.id);
                    const categoryId = override ?? row.categoryId;
                    const bt = statuses.get(row.transactionId);
                    // A searched id Braintree doesn't know (e.g. a sandbox
                    // test record) is flagged so it doesn't pass as money in.
                    const missing =
                        braintreeStatusLoaded && !!row.transactionId && !bt;
                    return {
                        ...row,
                        categoryId,
                        categoryName:
                            byId.get(categoryId)?.name ??
                            (categoryId || 'Uncategorized'),
                        categoryOverridden: !!override,
                        braintreeStatus: missing
                            ? NOT_IN_BRAINTREE
                            : bt?.status,
                        payerName:
                            row.payerName ||
                            bt?.payerName ||
                            contacts.get(studentIdByRow.get(row.id) ?? '') ||
                            '',
                        payerEmail: row.payerEmail || bt?.payerEmail || '',
                        refundedAmount: bt?.refundedAmount ?? 0,
                        method:
                            row.method === 'unknown' && bt
                                ? bt.method
                                : row.method,
                    };
                })
                .sort((a, b) => b.date.localeCompare(a.date));

            response.send({
                transactions,
                categories,
                braintreeStatusLoaded,
            } satisfies GetFinanceTransactionsResponse);
        }
    );
