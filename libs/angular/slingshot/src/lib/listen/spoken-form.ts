/** What a written word can sound like: each way is lower case words of a-z and '. */
export type SpokenForms = string[][];

const ONES =
    'zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(
        ' '
    );
const TENS =
    'zero ten twenty thirty forty fifty sixty seventy eighty ninety'.split(' ');
const SCALES: [number, string][] = [
    [1e9, 'billion'],
    [1e6, 'million'],
    [1e3, 'thousand'],
    [100, 'hundred'],
];
const ORDINALS: Record<string, string> = {
    one: 'first',
    two: 'second',
    three: 'third',
    five: 'fifth',
    eight: 'eighth',
    nine: 'ninth',
    twelve: 'twelfth',
};
const SYMBOLS: Record<string, string> = {
    '&': 'and',
    '+': 'plus',
    '=': 'equals',
    '@': 'at',
    '%': 'percent',
    '#': 'number',
    '°': 'degrees',
    '½': 'half',
    '¼': 'quarter',
};
/** Said in full, though some of these also spell a word or are read by letter. */
const SHORT_FORMS: Record<string, string[]> = {
    mr: ['mister'],
    mrs: ['missus'],
    ms: ['miss'],
    dr: ['doctor', 'drive'],
    st: ['saint', 'street'],
    mt: ['mount'],
    vs: ['versus'],
    etc: ['et cetera'],
    wv: ['west virginia'],
    usa: ['united states'],
    ft: ['feet', 'foot'],
    in: ['inches', 'inch'],
    mi: ['miles', 'mile'],
    km: ['kilometers'],
    cm: ['centimeters'],
    mm: ['millimeters'],
    m: ['meters', 'million'],
    l: ['liters', 'liter'],
    ml: ['milliliters'],
    mg: ['milligrams'],
    g: ['grams'],
    kg: ['kilograms'],
    lb: ['pounds', 'pound'],
    lbs: ['pounds'],
    oz: ['ounces'],
    gal: ['gallons'],
    mph: ['miles an hour', 'miles per hour'],
    ppm: ['parts per million'],
    f: ['fahrenheit'],
    c: ['celsius'],
    x: ['times'],
    k: ['thousand'],
};

function sayNumber(value: number): string {
    if (value < 20) return ONES[value];
    if (value < 100) {
        const rest = value % 10;
        return TENS[Math.floor(value / 10)] + (rest ? ` ${ONES[rest]}` : '');
    }
    for (const [size, name] of SCALES) {
        if (value >= size) {
            const rest = value % size;
            const start = `${sayNumber(Math.floor(value / size))} ${name}`;
            return rest ? `${start} ${sayNumber(rest)}` : start;
        }
    }
    return '';
}

const sayDigits = (digits: string) =>
    [...digits].map((digit) => ONES[Number(digit)]).join(' ');

/** Like a year: 1994 is nineteen ninety four, and 1500 is fifteen hundred. */
function sayPairs(value: number): string {
    const [first, last] = [Math.floor(value / 100), value % 100];
    const end = last
        ? last < 10
            ? `oh ${ONES[last]}`
            : sayNumber(last)
        : 'hundred';
    return `${sayNumber(first)} ${end}`;
}

function wholeNumber(digits: string): string[] {
    const value = Number(digits);
    if (!Number.isSafeInteger(value) || value >= 1e12) {
        return [sayDigits(digits)];
    }
    const said = [sayNumber(value)];
    if (value >= 1100 && value < 10_000 && value % 1000) {
        said.push(sayPairs(value));
    }
    if (value > 100) {
        said.push(said[0].replace(/ hundred (?=\w)/, ' hundred and '));
        if (value > 2000 && value < 2100) {
            said.push(said[0].replace('thousand', 'thousand and'));
        }
    }
    if (/^1(00|\d\d|000|000000)$/.test(String(value))) {
        said.push(said[0].replace(/^one/, 'a'));
    }
    if (digits.length === 3 || /^0\d/.test(digits)) {
        said.push(sayDigits(digits));
    }
    return said;
}

function toOrdinal(said: string): string {
    return said.replace(/\w+$/, (last) => {
        if (ORDINALS[last]) return ORDINALS[last];
        return `${last.replace(/y$/, 'ie').replace(/t$/, '')}th`;
    });
}

const toPlural = (said: string) => said.replace(/y$/, 'ie') + 's';

/** Every pairing of the ways to say two parts, one after the other. */
const joinWays = (before: string[], after: string[]) =>
    before.flatMap((a) => after.map((b) => `${a} ${b}`.trim()));

function lettersOf(word: string): string {
    return [...word.replace(/'/g, '')].join(' ');
}

function sayLetters(part: string): string[] {
    const word = part.toLowerCase();
    const full = SHORT_FORMS[word];
    const isInitials =
        /^(?=.{2,5}$)([A-Z]+s?|[a-z]?[A-Z]+)$/.test(part) ||
        !/[aeiouy]/.test(word);
    return [
        word,
        ...(full ?? []),
        ...(isInitials && word.length > 1 ? [lettersOf(word)] : []),
    ];
}

function sayPart(part: string): string[] {
    if (SYMBOLS[part]) return [SYMBOLS[part]];
    if (!/^[\d.]/.test(part)) return sayLetters(part);
    const ordinal = /^(\d+)(st|nd|rd|th)$/i.exec(part);
    if (ordinal) return wholeNumber(ordinal[1]).map(toOrdinal);
    const plural = /^(\d+)'?s$/i.exec(part);
    if (plural) return wholeNumber(plural[1]).map(toPlural);
    const [whole, decimals] = part.split('.');
    if (!decimals) return wholeNumber(whole);
    const start = whole ? wholeNumber(whole) : ['', 'zero'];
    return joinWays(start, [`point ${sayDigits(decimals)}`]);
}

/** Undefined for something that isn't said, like a dash. */
export function spokenForms(written: string): SpokenForms | undefined {
    const plain = written
        .normalize('NFD')
        .replace(/\p{Mn}/gu, '')
        .replace(/[’‘]/g, "'")
        .replace(/(\d),(?=\d{3})/g, '$1')
        .replace(/(\d):00\b/g, '$1')
        .replace(/\$(\d+(?:\.\d+)?)/g, '$1 dollars')
        .replace(/(\d)[-–](?=\d)/g, '$1 to ')
        .replace(/\b1\/2\b/g, '½');
    const parts =
        plain.match(
            /\d+(?:st|nd|rd|th|'?s)\b|\d+(?:\.\d+)?|\.\d+|[a-z]+(?:'[a-z]+)*|[&+=@%#°½¼]/gi
        ) ?? [];
    if (!parts.length) return undefined;
    const ways = parts.map(sayPart).reduce(joinWays);
    return [...new Set(ways)].slice(0, 12).map((way) => way.split(' '));
}
