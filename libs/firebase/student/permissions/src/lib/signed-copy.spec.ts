import { FIRST_WORDING } from './first-wording';
import { renderSignedCopy } from './signed-copy';

describe('renderSignedCopy', () => {
    const copy = renderSignedCopy({
        userId: 'parent',
        name: 'Robin <b>Alder</b>',
        // The evening before, in West Virginia.
        signedAt: '2026-12-22T01:30:00.000Z',
        childIds: ['j', 'w'],
        children: [
            { id: 'j', firstName: 'Juniper', lastName: 'Alder' },
            { id: 'w', firstName: 'Wren', lastName: 'Alder' },
        ],
        documents: [...FIRST_WORDING],
    });

    it('has every word that was signed', () => {
        for (const { title, text } of FIRST_WORDING) {
            expect(copy.text).toContain(title);
            expect(copy.text).toContain(text);
        }
    });

    it('says who signed, for whom and when', () => {
        expect(copy.subject).toBe(
            'Your signed permissions for Juniper Alder and Wren Alder'
        );
        expect(copy.text).toMatch(
            /Signed by Robin <b>Alder<\/b> on December 21, 2026 at 8:30/
        );
    });

    it("doesn't let what was typed become part of the page", () => {
        expect(copy.html).toContain('Robin &lt;b&gt;Alder&lt;/b&gt;');
        expect(copy.html).not.toContain('<b>');
    });
});
