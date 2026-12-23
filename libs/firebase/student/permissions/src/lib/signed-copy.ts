import { paragraphsOf } from '@sol/student/domain';
import type { Signature } from './permission.repository';

const escapeHtml = (text: string): string =>
    text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');

/** The parent's copy: every word they signed, by whom, for whom and when. */
export function renderSignedCopy({
    name,
    signedAt,
    children,
    documents,
}: Signature): { subject: string; html: string; text: string } {
    const names = new Intl.ListFormat('en-US').format(
        children.map(({ firstName, lastName }) => `${firstName} ${lastName}`)
    );
    const when = new Date(signedAt).toLocaleString('en-US', {
        dateStyle: 'long',
        timeStyle: 'short',
        timeZone: 'America/New_York',
    });
    const intro = `This is your copy of the permissions you signed for ${names}. Keep it for your records.`;
    const signed = `Signed by ${name} on ${when} (Eastern).`;
    return {
        subject: `Your signed permissions for ${names}`,
        text: [
            intro,
            ...documents.flatMap(({ title, version, text }) => [
                `${title} (version ${version})`,
                ...paragraphsOf(text),
            ]),
            signed,
        ].join('\n\n'),
        html: [
            `<p>${escapeHtml(intro)}</p>`,
            ...documents.flatMap(({ title, version, text }) => [
                `<h2>${escapeHtml(title)} (version ${version})</h2>`,
                ...paragraphsOf(text).map((p) => `<p>${escapeHtml(p)}</p>`),
            ]),
            `<p><strong>${escapeHtml(signed)}</strong></p>`,
        ].join('\n'),
    };
}
