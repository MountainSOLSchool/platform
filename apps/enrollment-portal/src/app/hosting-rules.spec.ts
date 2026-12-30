import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
// What the Hosting emulator matches addresses with.
import { configMatcher } from 'superstatic/lib/utils/patterns';

interface HostingRule {
    source: string;
    function?: string;
    destination?: string;
    headers?: Array<{ key: string; value: string }>;
}

const { hosting } = JSON.parse(
    readFileSync(resolve(__dirname, '../../../../firebase.json'), 'utf8')
) as {
    hosting: Array<{
        rewrites: Array<HostingRule>;
        headers: Array<HostingRule>;
    }>;
};

/** Hosting looks at its rules before the app gets to see the address. */
it.each(['/enroll', '/classes'])(
    'leaves %s to the app, not the function of that name',
    (page) => {
        const sentToFunctions = hosting
            .flatMap(({ rewrites }) => rewrites)
            .filter((rule) => rule.function)
            .map(({ source }) => source);
        expect(sentToFunctions.length).toBeGreaterThan(0);
        expect(sentToFunctions).not.toContain(page);
    }
);

it('sends Apple to its file, before the rule that sends everything to the app', () => {
    const root = resolve(__dirname, '../../../..');
    const rules = hosting[0].rewrites;
    const apple = rules.findIndex(({ source }) =>
        source.startsWith('/.well-known/apple-developer-merchantid')
    );
    expect(apple).toBeGreaterThan(-1);
    expect(apple).toBeLessThan(
        rules.findIndex(({ source }) => source === '**')
    );
    expect(
        readFileSync(
            resolve(
                root,
                `apps/enrollment-portal/src${rules[apple].destination}`
            ),
            'utf8'
        )
    ).toMatch(/^[0-9a-f]+$/);
});

describe('how long browsers keep a page', () => {
    /** The last rule that matches wins. */
    const headerOf = (page: string, name: string) =>
        hosting
            .flatMap(({ headers }) => headers)
            .filter(({ source }) => configMatcher(page, { source }))
            .flatMap(({ headers }) => headers ?? [])
            .filter(({ key }) => key === name)
            .at(-1)?.value;
    const cachingOf = (page: string) => headerOf(page, 'Cache-Control');

    // Kept pages ask for scripts that a release has replaced.
    it.each([
        '/',
        '/index.html',
        '/enroll',
        '/enroll/classes',
        '/user/login',
        '/admin',
        '/admin/classes/management',
        '/classes/enrollment',
        '/our-classes-and-more',
    ])('never keeps %s', (page) => {
        expect(cachingOf(page)).toBe('no-cache, no-store, must-revalidate');
    });

    // Hosting's rules apply to 200s only, so errors keep the function's header.
    it.each([
        '/our-classes',
        '/our-classes/sitemap.xml',
        '/our-classes/winter2027/id/creek-walk',
    ])('keeps %s for ten minutes', (page) => {
        expect(cachingOf(page)).toBe('public, max-age=300, s-maxage=600');
    });

    it('keeps scripts for an hour', () => {
        expect(cachingOf('/main-ABC123.js')).toBe('max-age=3600');
    });

    // A kept worker would keep an old Slingshot, or one that's switched off.
    it('never keeps the Slingshot worker, and lets it run those pages only', () => {
        const worker = '/slingshot/sw.js';
        expect(cachingOf(worker)).toBe('no-cache, no-store, must-revalidate');
        expect(headerOf(worker, 'Service-Worker-Allowed')).toBe('/slingshot');
        for (const page of ['/', '/enroll', '/slingshot', '/main-ABC123.js']) {
            expect(headerOf(page, 'Service-Worker-Allowed')).toBeUndefined();
        }
    });
});
