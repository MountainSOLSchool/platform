import { Marked } from 'marked';
import { escapeHtml, Html } from './html';

const isSafeLink = (href: string): boolean =>
    /^(https?:\/\/|mailto:)/i.test(href);

/** Staff write descriptions in Markdown. HTML in them is shown as text. */
const markdown = new Marked({
    renderer: {
        html: ({ text }) => escapeHtml(text),
        image: () => '',
        // The page has its own h1 and h2.
        heading({ tokens }) {
            return `<h3>${this.parser.parseInline(tokens)}</h3>`;
        },
        link({ href, tokens }) {
            const text = this.parser.parseInline(tokens);
            return isSafeLink(href)
                ? `<a href="${escapeHtml(href)}">${text}</a>`
                : text;
        },
    },
});

export const descriptionHtml = (description: string): Html =>
    new Html(markdown.parse(description, { async: false }));

export const descriptionText = (description: string): string =>
    description
        .replace(/<[^>]*>/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
        .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
        .replace(/^\s*(#+|[-*+>]|\d+\.)\s+/gm, '')
        .replace(/[*_`]/g, '')
        .replace(/\s+/g, ' ')
        .trim();

export function shorten(text: string, length: number): string {
    if (text.length <= length) return text;
    const cut = text.slice(0, length - 1);
    return `${cut.slice(0, cut.lastIndexOf(' ')).replace(/[\s.,;:]+$/, '')}…`;
}
