/** @jest-environment jsdom */
import {
    SAMPLE_NOW,
    SAMPLE_SEMESTERS,
    sampleClass,
} from '../sample/sample-semesters';
import { PublishedSemester } from './published-semester';
import { respond } from './respond';

const get = (path: string, semesters = SAMPLE_SEMESTERS) =>
    respond(path, semesters, SAMPLE_NOW);
const read = (path: string, semesters?: Array<PublishedSemester>) => {
    const { status, body } = get(path, semesters);
    expect(status).toBe(200);
    return new DOMParser().parseFromString(body, 'text/html');
};
const only = (
    overrides: Parameters<typeof sampleClass>[0]
): Array<PublishedSemester> => [
    {
        ...SAMPLE_SEMESTERS[0],
        classes: [sampleClass(overrides)],
        groups: [],
    },
];
const structuredData = (page: Document) =>
    JSON.parse(
        page.querySelector('script[type="application/ld+json"]')!.textContent!
    );
const buttons = (page: Document) =>
    [...page.querySelectorAll('.bar a')].map((link) =>
        link.getAttribute('href')
    );
const attribute = (page: Document, selector: string, name: string) =>
    page.querySelector(selector)?.getAttribute(name);

const TRACKS = '/our-classes/winter2027/sample-tracks/animal-tracks-signs';

describe('the listing', () => {
    it('shows each semester on offer, and leaves out past ones', () => {
        const page = read('/our-classes');
        expect(
            [...page.querySelectorAll('h2')].map((h2) => h2.textContent)
        ).toEqual(['Winter 2027', 'Spring 2027']);
        expect(page.body.textContent).not.toContain('Autumn Foraging');
    });

    it('links only to pages that exist', () => {
        const links = [...read('/our-classes').querySelectorAll('.card a')].map(
            (link) => link.getAttribute('href')!
        );
        expect(links).toHaveLength(7);
        for (const link of links) expect(get(link).status).toBe(200);
    });

    it('marks classes that are full or closed, and puts them last', () => {
        const badges = [...read('/our-classes').querySelectorAll('.badge')].map(
            (badge) => badge.textContent
        );
        expect(badges).toEqual(['Enrollment closed', 'Full']);
        const titles = [
            ...read('/our-classes').querySelectorAll('.cards:first-of-type h3'),
        ].map((h3) => h3.textContent);
        expect(titles.slice(4)).toEqual([
            'Winter Tree Detectives',
            'Campfire Cooking',
        ]);
    });

    it('says so when nothing is on offer', () => {
        expect(read('/our-classes', []).body.textContent).toContain(
            'No classes are open right now'
        );
    });
});

describe('a class page', () => {
    it('has the facts and a button that picks the class', () => {
        const page = read(TRACKS);
        expect(page.querySelector('h1')?.textContent).toBe(
            'Animal Tracks & Signs'
        );
        const facts = page
            .querySelector('dl')!
            .textContent!.replace(/\s+/g, ' ');
        for (const text of [
            'Tuesdays, 4pm-5:30pm',
            'Feb 2 to Mar 9, Winter 2027',
            '2 to 5',
            '$90 to $160, you choose',
            'Sample Campus, 1 Example Road',
        ]) {
            expect(facts).toContain(text);
        }
        expect(buttons(page)).toEqual(['/enroll/classes?add=sample-tracks']);
    });

    it('tells search engines and shared links about the class', () => {
        const page = read(TRACKS);
        expect(page.title).toBe(
            'Animal Tracks & Signs, Winter 2027 | Mountain SOL'
        );
        expect(attribute(page, 'link[rel=canonical]', 'href')).toBe(
            `https://enrollment.mountainsol.org${TRACKS}`
        );
        expect(attribute(page, 'meta[property="og:image"]', 'content')).toMatch(
            /^https:.*tracks\.jpg$/
        );
        const description = attribute(
            page,
            'meta[name=description]',
            'content'
        )!;
        expect(description).toContain('Tuesdays, 4pm-5:30pm');
        expect(description).not.toContain('**');
        expect(description.length).toBeLessThanOrEqual(155);
        expect(structuredData(page)).toMatchObject({
            '@type': 'EducationEvent',
            startDate: '2027-02-02',
            endDate: '2027-03-09',
            offers: {
                '@type': 'AggregateOffer',
                lowPrice: 90,
                highPrice: 160,
                availability: 'https://schema.org/InStock',
            },
        });
    });

    it('mentions the lower price of taking a group of classes together', () => {
        const page = read(
            '/our-classes/winter2027/sample-morning/forest-morning'
        );
        expect(page.body.textContent!.replace(/\s+/g, ' ')).toContain(
            'Costs less with Creek Afternoon: Full Saturday is $170 for both.'
        );
    });

    it.each([
        ['winter2027/sample-full/campfire-cooking', 'This class is full.'],
        [
            'winter2027/sample-closed/winter-tree-detectives',
            'Enrollment for this class is closed.',
        ],
        ['fall2026/sample-past/autumn-foraging', 'This class is over.'],
    ])('%s has no Enroll button, and says why', (path, notice) => {
        const page = read(`/our-classes/${path}`);
        expect(page.querySelector('.notice')?.textContent).toContain(notice);
        expect(buttons(page)).toEqual([]);
    });

    it('asks search engines to forget a class once it is over', () => {
        const page = read('/our-classes/fall2026/sample-past/autumn-foraging');
        expect(attribute(page, 'meta[name=robots]', 'content')).toBe('noindex');
    });

    it('offers an email for a class that is for information only', () => {
        expect(
            buttons(
                read('/our-classes/winter2027/sample-ask/homeschool-fridays')
            )
        ).toEqual(['mailto:info@mountainsol.org']);
    });

    it('stays open for enrollment through its last day in Eastern time', () => {
        const lastDay = only({ endMs: Date.parse('2027-01-15T05:00:00Z') });
        expect(buttons(read(TRACKS, lastDay))).toHaveLength(1);
        const { body } = respond(
            TRACKS,
            lastDay,
            Date.parse('2027-01-16T05:00:00Z')
        );
        expect(body).toContain('This class is over.');
    });

    it('works with no photo, dates, grades or description', () => {
        const page = read(
            TRACKS,
            only({
                thumbnailUrl: undefined,
                startMs: 0,
                endMs: 0,
                gradeRangeEnd: 0,
                description: undefined,
            })
        );
        expect(page.querySelector('.photo')).toBeNull();
        expect(page.querySelector('script')).toBeNull();
        expect(page.querySelector('dl')?.textContent).toContain('All ages');
    });
});

describe('addresses', () => {
    it.each([
        ['an old title', `${TRACKS.replace('tracks-signs', 'prints')}`],
        ['no title', '/our-classes/winter2027/sample-tracks'],
    ])('sends %s to the current address', (_, path) => {
        expect(get(path)).toMatchObject({
            status: 301,
            headers: { Location: TRACKS },
        });
    });

    it('sends a semester to its part of the listing', () => {
        expect(get('/our-classes/spring2027').headers['Location']).toBe(
            '/our-classes#spring2027'
        );
    });

    it.each([
        '/our-classes/winter2027/unknown/class',
        '/our-classes/unknown',
        '/our-classes/%E0%A4%A',
        '/elsewhere',
    ])('answers 404 for %s, with a way on', (path) => {
        const { status, body } = get(path);
        expect(status).toBe(404);
        expect(body).toContain('href="/our-classes"');
        expect(body).toContain('noindex');
    });

    it('answers 404 once a class is unpublished', () => {
        expect(get(TRACKS, only({ live: false })).status).toBe(404);
    });

    it('lists only current classes in the sitemap, and all of them work', () => {
        const { headers, body } = get('/our-classes/sitemap.xml');
        expect(headers['Content-Type']).toContain('application/xml');
        const paths = [
            ...body.matchAll(
                /<loc>https:\/\/enrollment\.mountainsol\.org(.*)<\/loc>/g
            ),
        ].map(([, path]) => path);
        expect(paths).toHaveLength(8);
        expect(paths).toContain(TRACKS);
        expect(body).not.toContain('sample-past');
        for (const path of paths) expect(get(path).status).toBe(200);
    });
});

describe('what stays private', () => {
    it.each(['/our-classes', TRACKS])(
        '%s has no teachers, counts or units',
        (path) => {
            const { body } = get(path);
            for (const secret of ['Privateteacher', '987', 'private-unit']) {
                expect(body).not.toContain(secret);
            }
        }
    );
});

it('shows HTML typed by staff as text, and drops unsafe links', () => {
    const attack = '</script><img src=x onerror=alert(1)>';
    const path =
        '/our-classes/winter2027/sample-tracks/script-img-src-x-onerror-alert-1';
    const page = read(
        path,
        only({
            title: attack,
            location: attack,
            thumbnailUrl: 'javascript:alert(1)',
            description: `${attack}\n\n[click](javascript:alert(1)) [ok](https://example.com)`,
        })
    );
    expect(page.querySelector('[onerror]')).toBeNull();
    expect(page.querySelectorAll('script')).toHaveLength(1);
    expect(structuredData(page).name).toBe(attack);
    expect(page.querySelector('h1')?.textContent).toBe(attack);
    expect(
        [...page.querySelectorAll('.about a')].map((link) =>
            link.getAttribute('href')
        )
    ).toEqual(['https://example.com']);
});
