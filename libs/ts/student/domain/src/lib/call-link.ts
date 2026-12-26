/**
 * What to dial for a phone number as someone typed it: the first number in it,
 * and a pause before any extension. Nothing when there's no number to call.
 */
export function callLink(phone: string | undefined): string | undefined {
    const typed = phone ?? '';
    for (const { 0: run, index } of typed.matchAll(/\+?[\d(][\d\s().-]*/g)) {
        const digits = run.replace(/[^\d+]/g, '');
        if (digits.length < 7) continue;
        // Two numbers in one box, with only a space between them.
        const longest = digits.startsWith('1') ? 11 : 10;
        const number = digits.startsWith('+')
            ? digits
            : digits.slice(0, longest);
        const [, extension] =
            typed
                .slice(index + run.length)
                .match(/^(?:extension|ext\.?|x|#)[\s.:]*(\d+)/i) ?? [];
        return `tel:${number}${extension ? `,${extension}` : ''}`;
    }
    return undefined;
}
