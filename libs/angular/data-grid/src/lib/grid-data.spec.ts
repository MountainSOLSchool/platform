import {
    formatDate,
    formatMoney,
    GridColumn,
    inRange,
    matchesSearch,
    nextSort,
    rangeBetween,
    sortRows,
    toCsv,
    toTsv,
    toTsvWithHeaders,
} from './grid-data';

interface Row {
    name: string;
    cost?: number;
    note?: string;
}

const COLUMNS: Array<GridColumn<Row>> = [
    { key: 'name', header: 'Name', value: (r) => r.name },
    {
        key: 'cost',
        header: 'Cost',
        money: true,
        value: (r) => formatMoney(r.cost),
    },
    { key: 'note', header: 'Note', value: (r) => r.note ?? '' },
];
const names = (rows: Array<Row>) => rows.map(({ name }) => name);

describe('grid data', () => {
    it('writes dates and amounts the way Sheets reads them', () => {
        const date = new Date(2026, 11, 3, 9, 5);
        expect(formatDate(date.toISOString())).toBe('2026-12-03 09:05');
        expect(formatDate(date.getTime())).toBe('2026-12-03 09:05');
        expect(formatDate('')).toBe('');
        expect([0, 12.5, undefined, null].map(formatMoney)).toEqual([
            '0.00',
            '12.50',
            '',
            '',
        ]);
    });

    it('normalizes a range drawn in any direction', () => {
        const range = rangeBetween({ row: 4, col: 1 }, { row: 2, col: 3 });
        expect(range).toEqual({
            rowStart: 2,
            rowEnd: 4,
            colStart: 1,
            colEnd: 3,
        });
        expect(inRange(range, 4, 3)).toBe(true);
        expect(inRange(range, 5, 3)).toBe(false);
        expect(inRange(undefined, 0, 0)).toBe(false);
    });

    it('searches every column, whatever the case', () => {
        const row = { name: 'Wren Alder', cost: 90, note: 'Check' };
        for (const found of ['', '  ', 'ALDER', '90.0', ' check '])
            expect(matchesSearch(row, COLUMNS, found)).toBe(true);
        expect(matchesSearch(row, COLUMNS, 'fern')).toBe(false);
    });

    describe('sorting', () => {
        const rows: Array<Row> = [
            { name: 'wren', cost: 100 },
            { name: 'Ada' },
            { name: 'Fern', cost: 20 },
        ];

        it('sorts words without case and money as numbers', () => {
            expect(
                names(
                    sortRows(rows, COLUMNS, { key: 'name', direction: 'asc' })
                )
            ).toEqual(['Ada', 'Fern', 'wren']);
            expect(
                names(
                    sortRows(rows, COLUMNS, { key: 'cost', direction: 'asc' })
                )
            ).toEqual(['Fern', 'wren', 'Ada']);
        });

        it('keeps blanks last when reversed', () => {
            expect(
                names(
                    sortRows(rows, COLUMNS, { key: 'cost', direction: 'desc' })
                )
            ).toEqual(['wren', 'Fern', 'Ada']);
        });

        it('leaves the order alone without a sort, or for a column that has gone', () => {
            expect(sortRows(rows, COLUMNS, undefined)).toEqual(rows);
            expect(
                sortRows(rows, COLUMNS, { key: 'gone', direction: 'asc' })
            ).toEqual(rows);
        });

        it('goes up, then down, then off', () => {
            const up = nextSort(undefined, 'name');
            const down = nextSort(up, 'name');
            expect(up).toEqual({ key: 'name', direction: 'asc' });
            expect(down).toEqual({ key: 'name', direction: 'desc' });
            expect(nextSort(down, 'name')).toBeUndefined();
            expect(nextSort(down, 'cost')).toEqual({
                key: 'cost',
                direction: 'asc',
            });
        });
    });

    it('copies part of the table, or all of it with headers', () => {
        const rows = [
            { name: 'Ada', cost: 5, note: 'a\tb\nc' },
            { name: 'Fern', cost: 6 },
        ];
        expect(
            toTsv(rows, COLUMNS, {
                rowStart: 0,
                rowEnd: 1,
                colStart: 0,
                colEnd: 1,
            })
        ).toBe('Ada\t5.00\nFern\t6.00');
        expect(toTsvWithHeaders(rows, COLUMNS)).toBe(
            'Name\tCost\tNote\nAda\t5.00\ta b c\nFern\t6.00\t'
        );
    });

    it('never lets text run as a formula, and leaves money alone', () => {
        const typed = ['=1+1', '+1 304', '-', '@now', ' =A1', '\t=A1'];
        for (const name of typed) {
            expect(toTsv([{ name, cost: -5 }], COLUMNS)).toMatch(
                /^'[^\t]*\t-5\.00\t$/
            );
            expect(toCsv([{ name, cost: -5 }], COLUMNS)).toContain(
                `\n'${name},-5.00,`
            );
        }
        expect(toTsv([{ name: 'Ada = Bo' }], COLUMNS)).toBe('Ada = Bo\t\t');
    });

    it('quotes CSV values that need it', () => {
        expect(toCsv([{ name: 'Pack, "large"' }], COLUMNS)).toBe(
            'Name,Cost,Note\r\n"Pack, ""large""",,'
        );
    });
});
