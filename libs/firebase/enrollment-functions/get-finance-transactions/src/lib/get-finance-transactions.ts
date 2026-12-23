import { Functions, Role } from '@sol/firebase/functions';
import { DatabaseUtility } from '@sol/firebase/database';
import {
    Braintree,
    MONEY_IN_STATUSES,
    type BraintreeSale,
    type BraintreeTransactionStatus,
} from '@sol/payments/braintree';
import {
    FinanceOverrideRepository,
    PaymentCategoryRepository,
} from '@sol/firebase/payments';
import { _getContactNames } from '@sol/firebase/enrollment-functions/shared';
import { SystemPaymentCategory } from '@sol/payments/domain';
import type {
    FinanceTransaction,
    GetFinanceTransactionsRequest,
    GetFinanceTransactionsResponse,
    PaymentCategory,
} from '@sol/ts/firebase/api-types';
import { NOT_IN_BRAINTREE } from '@sol/ts/firebase/api-types';
import type { DocumentData, Timestamp } from 'firebase-admin/firestore';
import { splitRefunds } from './split-refunds';

const MAX_RANGE_DAYS = 400;

type Row = Omit<
    FinanceTransaction,
    'categoryName' | 'categoryOverridden' | 'braintreeStatus' | 'refundedAmount'
> & {
    /** What we gave back ourselves; Braintree only knows the whole payment. */
    recordedRefund?: number;
};

const toIso = (value: unknown): string =>
    (value as Timestamp | undefined)?.toDate?.().toISOString() ?? '';

/** Coarse `purpose` values Braintree sales carried before categories existed. */
const LEGACY_PURPOSES: Record<string, string> = {
    charitable_donation: SystemPaymentCategory.Donation,
};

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
        Number(d['paidAmount'] ?? d['finalCost']) > 0 &&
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
        // `finalCost` goes down with partial refunds, which are also counted
        // as refunds.
        amount: Number(d['paidAmount'] ?? d['finalCost']),
        recordedRefund: d['refundedAmount'],
        categoryId: SystemPaymentCategory.Tuition,
        method: 'unknown',
        status: d['status'],
        payerName: '',
        payerEmail: d['contactEmail'] ?? '',
        details: d['studentName'] ? `Student: ${d['studentName']}` : '',
        transactionId: d['transactionId'],
    };
}

/** Counts on the day the check arrived. Unpaid ones never get here. */
function fromCheck(id: string, d: DocumentData): Row {
    const { on, number } = d['check'].received;
    return {
        id: `enrollment/${id}`,
        source: 'enrollment',
        sourceLabel: 'Class enrollment',
        // The same day in every US time zone.
        date: `${on}T12:00:00.000Z`,
        amount: Number(d['paidAmount'] ?? d['finalCost']),
        recordedRefund: d['refundedAmount'],
        categoryId: SystemPaymentCategory.Tuition,
        method: 'check',
        status: d['status'],
        payerName: '',
        payerEmail: d['contactEmail'] ?? '',
        details: [
            `Student: ${d['studentName']}`,
            ...(number ? [`Check ${number}`] : []),
        ].join(', '),
        transactionId: '',
    };
}

function fromBraintreeSale(sale: BraintreeSale, categoryIds: Set<string>): Row {
    const purpose = sale.customFields['purpose'] ?? '';
    return {
        id: `braintree/${sale.id}`,
        source: 'braintree',
        sourceLabel: 'Braintree only',
        date: sale.createdAt,
        amount: sale.amount,
        categoryId: categoryIds.has(purpose)
            ? purpose
            : (LEGACY_PURPOSES[purpose] ?? ''),
        method: sale.method,
        status: sale.status,
        payerName: '',
        payerEmail: '',
        details: sale.customFields['note'] ?? '',
        invoiceNumber: sale.orderId || undefined,
        transactionId: sale.id,
    };
}

/** Transaction ids the portal recorded, among those given (any date). */
async function recordedTransactionIds(ids: string[]): Promise<Set<string>> {
    const db = DatabaseUtility.getDatabase();
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 30) {
        chunks.push(ids.slice(i, i + 30));
    }
    const recorded = new Set<string>();
    // One chunk at a time, so a wide range can't fire hundreds of queries at once.
    for (const chunk of chunks) {
        const snapshots = await Promise.all(
            ['payments', 'donations', 'enrollment'].map((collection) =>
                db
                    .collection(collection)
                    .where('transactionId', 'in', chunk)
                    .select('transactionId')
                    .get()
            )
        );
        snapshots.forEach((s) =>
            s.docs.forEach((d) => recorded.add(d.get('transactionId')))
        );
    }
    return recorded;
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

async function receivedChecks(
    from: Date,
    to: Date
): Promise<Array<{ id: string; data: DocumentData }>> {
    const [first, last] = [from, to].map((day) =>
        day.toISOString().slice(0, 10)
    );
    // firestore-index-analyzer-ignore: a range on one field uses its automatic index
    const snapshot = await DatabaseUtility.getDatabase()
        .collection('enrollment')
        .where('check.received.on', '>=', first)
        .where('check.received.on', '<=', last)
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

            const [payments, venmoDonations, enrollments, checks, categories] =
                await Promise.all([
                    queryRange('payments', from, to),
                    queryRange('donations', from, to),
                    queryRange('enrollment', from, to),
                    receivedChecks(from, to),
                    PaymentCategoryRepository.getAll(),
                ]);

            const portalRows: Row[] = [
                ...payments.map((r) => fromPayment(r.id, r.data)),
                ...venmoDonations.map((r) => fromVenmoDonation(r.id, r.data)),
                ...enrollments.map((r) => fromEnrollment(r.id, r.data)),
                ...checks
                    .map((r) => fromCheck(r.id, r.data))
                    .filter(
                        ({ date }) =>
                            date >= from.toISOString() &&
                            date <= to.toISOString()
                    ),
            ].filter((r): r is Row => !!r);

            let braintreeStatusLoaded = true;
            let statuses = new Map<string, BraintreeTransactionStatus>();
            let candidates: BraintreeSale[] = [];
            try {
                const braintree = new Braintree(secrets, strings);
                const inRange = await braintree.getSalesInRange(from, to);
                const portalIds = new Set(
                    portalRows.map((r) => r.transactionId).filter(Boolean)
                );
                const inRangeIds = new Set(inRange.map((sale) => sale.id));
                const elsewhere = await braintree.getTransactionStatuses(
                    [...portalIds].filter((id) => !inRangeIds.has(id))
                );
                statuses = new Map([
                    ...inRange.map((sale) => [sale.id, sale] as const),
                    ...elsewhere,
                ]);
                candidates = inRange.filter(
                    (sale) =>
                        !portalIds.has(sale.id) &&
                        MONEY_IN_STATUSES.has(sale.status)
                );
                // The emulator mocks Braintree unless the sandbox tier is on.
                braintreeStatusLoaded =
                    process.env['FUNCTIONS_EMULATOR'] !== 'true' ||
                    process.env['BRAINTREE_SANDBOX_IN_EMULATOR'] === 'true';
            } catch (error) {
                console.error('Braintree lookup failed:', error);
                braintreeStatusLoaded = false;
            }

            // Outside the Braintree try: a Firestore failure here isn't Braintree's.
            // The portal may have recorded a sale under a date outside the range.
            const recorded = await recordedTransactionIds(
                candidates.map((sale) => sale.id)
            );
            const categoryIds = new Set(categories.map((c) => c.id));
            const braintreeOnly = candidates
                .filter((sale) => !recorded.has(sale.id))
                .map((sale) => fromBraintreeSale(sale, categoryIds));

            const rows = [...portalRows, ...braintreeOnly];
            const overrides =
                await FinanceOverrideRepository.getCategoryOverrides(
                    rows.map((r) => r.id)
                );

            const studentIdByRow = new Map<string, string>(
                [...enrollments, ...checks]
                    .filter((r) => r.data['studentId'])
                    .map((r) => [`enrollment/${r.id}`, r.data['studentId']])
            );
            const contacts = await _getContactNames([
                ...studentIdByRow.values(),
            ]);

            const byId = new Map<string, PaymentCategory>(
                categories.map((c) => [c.id, c])
            );
            const refunds = splitRefunds(rows, statuses);
            const transactions: FinanceTransaction[] = rows
                .map(({ recordedRefund, ...row }) => {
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
                        refundedAmount:
                            refunds.get(row.id) ??
                            (row.method === 'check'
                                ? (recordedRefund ?? 0)
                                : 0),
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
