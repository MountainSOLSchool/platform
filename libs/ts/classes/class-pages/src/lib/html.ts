/** Markup that is safe to print as it is. */
export class Html {
    constructor(readonly markup: string) {}
}

type Value = Html | string | number | undefined | false | Array<Value>;

const ENTITIES: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
};

export const escapeHtml = (text: string): string =>
    text.replace(/[&<>"']/g, (character) => ENTITIES[character]);

function print(value: Value): string {
    if (value === undefined || value === false) return '';
    if (Array.isArray(value)) return value.map(print).join('');
    return value instanceof Html ? value.markup : escapeHtml(String(value));
}

/** Escapes everything put into it, except other `html`. */
export const html = (
    strings: TemplateStringsArray,
    ...values: Array<Value>
): Html =>
    new Html(
        strings.reduce(
            (markup, text, index) => markup + print(values[index - 1]) + text
        )
    );
