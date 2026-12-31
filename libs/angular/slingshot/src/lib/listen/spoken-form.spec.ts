import { spokenForms } from './spoken-form';

const ways = (written: string) =>
    spokenForms(written)?.map((words) => words.join(' '));

it.each([
    ['Creek,', 'creek'],
    ['Decker’s', "decker's"],
    ['mine-drainage', 'mine drainage'],
    ['café.', 'cafe'],
    ['&', 'and'],
    ['100%', 'one hundred percent'],
    ['3.5,', 'three point five'],
    ['0.05', 'zero point zero five'],
    ['16', 'sixteen'],
    ['1,500', 'fifteen hundred'],
    ['1,500', 'one thousand five hundred'],
    ['1994,', 'nineteen ninety four'],
    ['2006', 'two thousand and six'],
    ['2026.', 'twenty twenty six'],
    ['1990s', 'nineteen nineties'],
    ['3,000,000', 'three million'],
    ['100', 'a hundred'],
    ['911', 'nine one one'],
    ['1st', 'first'],
    ['22nd', 'twenty second'],
    ['20th', 'twentieth'],
    ['$5', 'five dollars'],
    ['5-10', 'five to ten'],
    ['8:30', 'eight thirty'],
    ['2L', 'two liters'],
    ['60mph', 'sixty miles an hour'],
    ['pH.', 'p h'],
    ['DEP', 'd e p'],
    ['WV', 'west virginia'],
])('knows %s can be said as %s', (written, said) => {
    expect(ways(written)).toContain(said);
});

it('leaves out what is not said', () => {
    expect(spokenForms('—')).toBeUndefined();
    expect(spokenForms('...')).toBeUndefined();
    expect(spokenForms('🐸')).toBeUndefined();
});

it('uses only letters the model knows', () => {
    for (const written of ['Ñandú', '½', '12:05', '1/2', 'https://a.org/x2']) {
        expect(ways(written)?.join(' ')).toMatch(/^[a-z' ]+$/);
    }
});
