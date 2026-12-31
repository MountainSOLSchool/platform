import { fitsGrades, possibleGrades } from './school-grade';

describe('possibleGrades', () => {
    it.each([
        ['winter', '2018-03-09', '2027-01-04', 3, 3],
        ['the same school year, in spring', '2018-03-09', '2027-04-05', 3, 3],
        ['the next one, in fall', '2018-03-09', '2027-08-30', 4, 4],
        ['born after both cutoffs', '2018-10-09', '2027-01-04', 2, 2],
        ['born between the cutoffs', '2018-07-20', '2027-01-04', 2, 3],
        ['summer, finishing or starting', '2018-03-09', '2027-06-14', 3, 4],
        ['kindergarten', '2021-05-01', '2027-01-04', 0, 0],
    ])('%s', (_, born, day, lowest, highest) => {
        expect(possibleGrades(born, day)).toEqual({ lowest, highest });
    });

    it("doesn't guess from a birth date that can't be right", () => {
        expect(possibleGrades('2026-03-09', '2027-01-04')).toBeUndefined();
    });
});

describe('fitsGrades', () => {
    const range = (gradeRangeStart: number, gradeRangeEnd: number) => ({
        gradeRangeStart,
        gradeRangeEnd,
    });

    it('takes a child who could be in any of its grades', () => {
        const grades = { lowest: 2, highest: 3 };
        expect(fitsGrades(grades, range(3, 5))).toBe(true);
        expect(fitsGrades(grades, range(0, 2))).toBe(true);
        expect(fitsGrades(grades, range(4, 8))).toBe(false);
    });

    it('takes everyone when it has no grades', () => {
        expect(fitsGrades(undefined, range(0, 0))).toBe(true);
    });

    it("doesn't know without a grade", () => {
        expect(fitsGrades(undefined, range(2, 5))).toBeUndefined();
    });
});
