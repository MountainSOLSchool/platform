import {
    formatDate,
    formatMoney,
    matchesSearch,
    type GridColumn,
    type TotalChip,
} from '@sol/angular/data-grid';
import type { SemesterEnrollment } from '@sol/classes/domain';

export type Standing = 'enrolled' | 'check-due' | 'revoked';

interface EnrolledClass {
    id: string;
    /** Unknown on the oldest records. */
    semesterId: string;
    name: string;
}

export type EnrollmentRow = SemesterEnrollment & {
    enrolledClasses: Array<EnrolledClass>;
    paidWith: string;
    standing: Standing;
};

export interface EnrollmentFilters {
    semesterId: string;
    classIds: ReadonlyArray<string>;
    standings: ReadonlyArray<string>;
    search: string;
}

const STANDINGS: Array<{ id: Standing; name: string }> = [
    { id: 'enrolled', name: 'Enrolled' },
    { id: 'check-due', name: 'Check due' },
    { id: 'revoked', name: 'Revoked' },
];

const classesOf = (enrollment: SemesterEnrollment): Array<EnrolledClass> => {
    const classes =
        'classes' in enrollment && enrollment.classes?.length
            ? enrollment.classes
            : 'classIds' in enrollment
              ? (enrollment.classIds ?? []).map((id) => ({
                    id,
                    semesterId: '',
                }))
              : [];
    return classes.map(({ id, semesterId }, i) => ({
        id,
        semesterId,
        name: enrollment.classNames?.[i] ?? id,
    }));
};

const standingOf = ({ status, check }: SemesterEnrollment): Standing =>
    status === 'revoked'
        ? 'revoked'
        : check && !check.receivedOn
          ? 'check-due'
          : 'enrolled';

/** Newest first. */
export const toRows = (
    enrollments: ReadonlyArray<SemesterEnrollment>
): Array<EnrollmentRow> =>
    [...enrollments]
        .sort((a, b) => b.timestamp._seconds - a.timestamp._seconds)
        .map((enrollment) => ({
            ...enrollment,
            enrolledClasses: classesOf(enrollment),
            paidWith: enrollment.paidTogetherWith?.join(', ') ?? '',
            standing: standingOf(enrollment),
        }));

/** Dates start with the year, so the column sorts. */
export const describeCheck = ({ check, status }: SemesterEnrollment): string =>
    !check
        ? ''
        : check.receivedOn
          ? `Received ${check.receivedOn}`
          : status === 'revoked'
            ? 'Never received'
            : `Due ${check.dueOn}`;

/** Leaves out columns that would be blank all the way down. */
export function columnsFor(
    rows: ReadonlyArray<EnrollmentRow>
): Array<GridColumn<EnrollmentRow>> {
    const mostDiscounts = Math.max(
        0,
        ...rows.map(({ discounts }) => discounts?.length ?? 0)
    );
    return [
        {
            key: 'student',
            header: 'Student Name',
            value: (e) => e.studentName ?? '',
        },
        {
            key: 'date',
            header: 'Date',
            value: (e) => formatDate(e.timestamp._seconds * 1000),
        },
        {
            key: 'classes',
            header: 'Classes',
            wrap: true,
            value: (e) => e.enrolledClasses.map(({ name }) => name).join(', '),
        },
        {
            key: 'cost',
            header: 'Final Cost',
            money: true,
            value: (e) => formatMoney(e.finalCost),
        },
        ...(rows.some(({ paidWith }) => paidWith)
            ? [
                  {
                      key: 'paidWith',
                      header: 'Paid With',
                      wrap: true,
                      value: (e: EnrollmentRow) => e.paidWith,
                  },
              ]
            : []),
        ...(rows.some(({ check }) => check)
            ? [{ key: 'check', header: 'Check', value: describeCheck }]
            : []),
        {
            key: 'status',
            header: 'Status',
            value: (e) => (e.status === 'revoked' ? 'Revoked' : 'Enrolled'),
        },
        ...Array.from({ length: mostDiscounts }, (_, i) => [
            {
                key: `discount${i}Name`,
                header: `Discount ${i + 1} Name`,
                value: (e: EnrollmentRow) =>
                    e.discounts?.[i]?.description ?? '',
            },
            {
                key: `discount${i}Amount`,
                header: `Discount ${i + 1} Amount`,
                money: true,
                value: (e: EnrollmentRow) =>
                    formatMoney(e.discounts?.[i]?.amount),
            },
        ]).flat(),
    ];
}

/** The classes in a semester that anyone is in, by name. */
export function classOptions(
    rows: ReadonlyArray<EnrollmentRow>,
    semesterId: string
): Array<EnrolledClass> {
    const byId = new Map(
        rows
            .flatMap(({ enrolledClasses }) => enrolledClasses)
            .filter((c) => !semesterId || c.semesterId === semesterId)
            .map((c) => [c.id, c])
    );
    return [...byId.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export const inSemester = (
    rows: ReadonlyArray<EnrollmentRow>,
    semesterId: string
): Array<EnrollmentRow> =>
    rows.filter(
        ({ enrolledClasses }) =>
            !semesterId ||
            enrolledClasses.some((c) => c.semesterId === semesterId)
    );

export function filterEnrollments(
    rows: ReadonlyArray<EnrollmentRow>,
    columns: ReadonlyArray<GridColumn<EnrollmentRow>>,
    { semesterId, classIds, standings, search }: EnrollmentFilters
): Array<EnrollmentRow> {
    return inSemester(rows, semesterId).filter(
        (e) =>
            (!classIds.length ||
                e.enrolledClasses.some(({ id }) => classIds.includes(id))) &&
            (!standings.length || standings.includes(e.standing)) &&
            matchesSearch(e, columns, search)
    );
}

/** A revoked enrollment keeps its old cost, which nobody owes any more. */
export const totalCost = (rows: ReadonlyArray<EnrollmentRow>): number =>
    rows
        .filter(({ standing }) => standing !== 'revoked')
        .reduce((sum, { finalCost }) => sum + Number(finalCost ?? 0), 0);

export function totalsByStanding(
    rows: ReadonlyArray<EnrollmentRow>
): Array<TotalChip> {
    return STANDINGS.map(({ id, name }) => {
        const those = rows.filter(({ standing }) => standing === id);
        return {
            id,
            name,
            count: those.length,
            ...(id !== 'revoked' && { amount: totalCost(those) }),
        };
    }).filter(({ count }) => count);
}
