/** A problem in someone's browser, with nothing they typed. */
export interface BrowserErrorReport {
    message: string;
    /** The page's route, like `/enroll/child/:childId`. Never a real id. */
    page: string;
    /** Places in our own scripts, like `main-ABC.js:1:2345`. */
    places: Array<string>;
}

/**
 * Takes out everything that could be personal. An error can quote what was
 * typed, or hold an address with an id or a sign-in link in it. Run in the
 * browser, so it's never sent, and again on the server, which can't know who
 * sent it.
 */
export function cleanErrorMessage(message: string): string {
    return (
        message
            .slice(0, 2000)
            // Not the apostrophe in "can't".
            .replace(
                /(?<![A-Za-z])["'`‘“][\s\S]*?(?:["'`’”](?![A-Za-z])|$)/g,
                '…'
            )
            .replace(/\b[a-z][a-z\d+.-]*:\/\/\S+/gi, '[address]')
            .replace(/\S+@\S+/g, '[email]')
            .replace(/(?:^|\s)\/\S+/g, ' [address]')
            .replace(/(?<![A-Za-z\d])(?!NG0?\d+\b)(?=\S*\d)[\w-]{12,}/g, '#')
            .replace(/(?<![A-Za-z\d])\(?\d[\d()./ -]*/g, '# ')
            .replace(/\s+/g, ' ')
            .trim()
            .slice(0, 200)
    );
}
