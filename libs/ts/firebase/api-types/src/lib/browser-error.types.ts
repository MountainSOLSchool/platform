/** A problem in someone's browser, with nothing they typed. */
export interface BrowserErrorReport {
    message: string;
    /** The page's route, like `/enroll/child/:childId`. Never a real id. */
    page: string;
    /** Places in our own scripts, like `main-ABC.js:1:2345`. */
    places: Array<string>;
}

/** One kind of quote, closed or cut off. A quote before a letter opens more. */
const QUOTED = ['""', "''", '``', '“”', '‘’'].map(
    ([open, close]) =>
        new RegExp(
            `${open}(?:\\\\.|[^\\\\])*?(?:${close}(?![A-Za-z\\d])|\\\\?$)`,
            'gs'
        )
);
const APOSTROPHE = '\u0001';

/**
 * Takes out everything that could be personal. An error can quote what was
 * typed, or hold an address with an id or a sign-in link in it. Run in the
 * browser, so it's never sent, and again on the server, which can't know who
 * sent it.
 *
 * No lookbehind here: Safari before 16.4 can't read a script that has it.
 */
export function cleanErrorMessage(message: string): string {
    // So the one in "can't" doesn't look like a quote.
    const unquoted = message
        .slice(0, 2000)
        .replace(/([A-Za-z])['’](?=[A-Za-z])/g, `$1${APOSTROPHE}`);
    return QUOTED.reduce((text, quoted) => text.replace(quoted, '…'), unquoted)
        .replaceAll(APOSTROPHE, "'")
        .replace(/\b[a-z][a-z\d+.-]*:\/\/\S+/gi, '[address]')
        .replace(/\S+@\S+/g, '[email]')
        .replace(/(?:^|\s)\/\S+/g, ' [address]')
        .replace(/[\w-]{12,}/g, (word) => (/\d/.test(word) ? '#' : word))
        .replace(/[A-Za-z]*\d[\d()./ -]*/g, (number) =>
            // Angular's error codes.
            /^NG\d{1,6}[ .)]*$/.test(number) ? number : '# '
        )
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 200);
}
