import type { SemesterEnrollment } from '@sol/classes/domain';
import {
    classOptions,
    columnsFor,
    EnrollmentFilters,
    filterEnrollments,
    toRows,
    totalCost,
    totalsByStanding,
} from './enrollment-table';

const enrollment = (overrides: object): SemesterEnrollment =>
    ({
        id: 'e',
        studentName: 'Ada Lovelace',
        studentId: 's',
        finalCost: 100,
        transactionId: 't',
        timestamp: { _seconds: 0 },
        discounts: [],
        status: 'enrolled',
        classes: [],
        ...overrides,
    }) as SemesterEnrollment;

const rows = toRows([
    enrollment({
        studentName: 'Ada',
        timestamp: { _seconds: 4 },
        classes: [
            { id: 'birds', semesterId: 'fall' },
            { id: 'trees', semesterId: 'spring' },
        ],
        classNames: ['Birds', 'Trees'],
        discounts: [{ description: 'Sibling', amount: 10 }],
    }),
    enrollment({
        studentName: 'Fern',
        timestamp: { _seconds: 3 },
        finalCost: 40,
        classes: [{ id: 'birds', semesterId: 'fall' }],
        classNames: ['Birds'],
        check: { dueOn: '2027-01-05' },
    }),
    enrollment({
        studentName: 'Wren',
        timestamp: { _seconds: 2 },
        classes: [{ id: 'trees', semesterId: 'spring' }],
        classNames: ['Trees'],
        status: 'revoked',
        check: { dueOn: '2027-01-05' },
    }),
    enrollment({
        studentName: 'Old Record',
        timestamp: { _seconds: 1 },
        classes: undefined,
        classIds: ['knots'],
        classNames: ['Knots'],
        discounts: undefined,
    }),
]);
const columns = columnsFor(rows);
const names = (filters: Partial<EnrollmentFilters>) =>
    filterEnrollments(rows, columns, {
        semesterId: '',
        classIds: [],
        standings: [],
        search: '',
        ...filters,
    }).map(({ studentName }) => studentName);

describe('enrollment table', () => {
    it('puts the newest first', () => {
        expect(names({})).toEqual(['Ada', 'Fern', 'Wren', 'Old Record']);
    });

    it.each<[Partial<EnrollmentFilters>, Array<string>]>([
        [{ semesterId: 'spring' }, ['Ada', 'Wren']],
        [{ classIds: ['birds'] }, ['Ada', 'Fern']],
        [{ classIds: ['birds', 'knots'] }, ['Ada', 'Fern', 'Old Record']],
        [{ standings: ['check-due'] }, ['Fern']],
        [{ standings: ['check-due', 'revoked'] }, ['Fern', 'Wren']],
        [{ search: 'sibling' }, ['Ada']],
        [{ search: 'due 2027' }, ['Fern']],
        [{ semesterId: 'fall', search: 'wren' }, []],
    ])('filters by %j', (filters, expected) => {
        expect(names(filters)).toEqual(expected);
    });

    it('lists the classes of one semester, or of all of them', () => {
        const options = (semesterId: string) =>
            classOptions(rows, semesterId).map(({ name }) => name);
        expect(options('')).toEqual(['Birds', 'Knots', 'Trees']);
        expect(options('fall')).toEqual(['Birds']);
    });

    it('leaves revoked costs out of the totals', () => {
        expect(totalCost(rows)).toBe(240);
        expect(totalsByStanding(rows)).toEqual([
            { id: 'enrolled', name: 'Enrolled', count: 2, amount: 200 },
            { id: 'check-due', name: 'Check due', count: 1, amount: 40 },
            { id: 'revoked', name: 'Revoked', count: 1 },
        ]);
    });

    it('has columns only for what there is', () => {
        const headers = (some: typeof rows) =>
            columnsFor(some).map(({ header }) => header);
        expect(headers(rows)).toEqual([
            'Student Name',
            'Date',
            'Classes',
            'Final Cost',
            'Check',
            'Status',
            'Discount 1 Name',
            'Discount 1 Amount',
        ]);
        expect(headers([rows[3]])).toEqual([
            'Student Name',
            'Date',
            'Classes',
            'Final Cost',
            'Status',
        ]);
    });
});
