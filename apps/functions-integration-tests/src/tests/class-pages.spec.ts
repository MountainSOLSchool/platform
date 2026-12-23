import {
    clearFirestoreEmulator,
    FirestoreRef,
    FirestoreTimestamp,
    serveEndpoints,
    setFirestoreDoc,
} from '../utils';

const NOW = 'this-term';
const PAST = 'last-term';
const STUDENT_ID = 'private-student-id';

const daysFromNow = (days: number) =>
    new FirestoreTimestamp(new Date(Date.now() + days * 86_400_000));

const addClass = (
    semesterId: string,
    id: string,
    changes: Record<string, unknown> = {}
) =>
    setFirestoreDoc(`semesters/${semesterId}/classes`, id, {
        name: 'Creek Walk',
        description: 'Wade in and look under rocks.',
        live: true,
        cost: 100,
        payment_range_lowest: 60,
        payment_range_highest: 140,
        location: 'Room A',
        weekday: 'M',
        daily_times: '4pm-5:30pm',
        class_type: 'Standard',
        grade_range_start: 2,
        grade_range_end: 5,
        thumbnailUrl: 'https://example.com/a.png',
        max_student_size: 12,
        instructors: [new FirestoreRef('teachers/teacher')],
        students: [new FirestoreRef(`students/${STUDENT_ID}`)],
        start: daysFromNow(7),
        end: daysFromNow(30),
        registration_end_date: daysFromNow(6),
        ...changes,
    });

describe('Public class pages', () => {
    let server: Awaited<ReturnType<typeof serveEndpoints>>;

    beforeAll(async () => {
        server = await serveEndpoints();
        await clearFirestoreEmulator();
        await setFirestoreDoc('config', 'activeSemester', { id: NOW });
        // Listed twice, which must not show it twice.
        await setFirestoreDoc('config', 'otherSemestersAvailableToEnroll', {
            list: [NOW],
        });
        await setFirestoreDoc('semesters', NOW, { displayName: 'This Term' });
        await setFirestoreDoc('semesters', PAST, { displayName: 'Last Term' });
        await setFirestoreDoc('teachers', 'teacher', {
            first_name: 'Sam',
            last_name: 'Finch',
        });
        await addClass(NOW, 'open');
        await addClass(NOW, 'full', { name: 'Full Up', max_student_size: 1 });
        await addClass(NOW, 'closed', {
            name: 'Too Late',
            registration_end_date: daysFromNow(-1),
        });
        await addClass(NOW, 'draft', { name: 'Secret Draft', live: false });
        await addClass(NOW, 'grouped', { name: 'Half Day' });
        await setFirestoreDoc(`semesters/${NOW}/groups`, 'group', {
            name: 'Both Halves',
            cost: 150,
            classIds: ['grouped'],
        });
        await addClass(PAST, 'finished', {
            name: 'Long Gone',
            start: daysFromNow(-60),
            end: daysFromNow(-30),
            registration_end_date: daysFromNow(-60),
        });
    });

    afterAll(() => server?.stop());

    /** As a search engine asks: no `Origin`, and redirects left to see. */
    const get = async (path: string) => {
        const response = await fetch(`${server.url}/classPages${path}`, {
            redirect: 'manual',
        });
        return {
            status: response.status,
            headers: response.headers,
            body: await response.text(),
        };
    };

    it('lists every published class of the semester on offer', async () => {
        const { status, headers, body } = await get('/our-classes');
        expect(status).toBe(200);
        expect(headers.get('content-type')).toContain('text/html');
        expect(headers.get('cache-control')).toBe(
            'public, max-age=300, s-maxage=600'
        );
        for (const title of ['Creek Walk', 'Full Up', 'Too Late', 'Half Day']) {
            expect(body).toContain(title);
        }
        expect(body.match(/>This Term<\/h2>/g)).toHaveLength(1);
        expect(body).not.toContain('Secret Draft');
        expect(body).not.toContain('Long Gone');
    });

    it('has a page for a class, with nothing private on it', async () => {
        const { status, body } = await get(
            `/our-classes/${NOW}/open/creek-walk`
        );
        expect(status).toBe(200);
        expect(body).toContain('/enroll/classes?add=open');
        expect(body).toContain('Wade in and look under rocks.');
        for (const secret of [STUDENT_ID, 'Finch']) {
            expect(body).not.toContain(secret);
        }
    });

    it('keeps the page of a finished class', async () => {
        const { status, body } = await get(
            `/our-classes/${PAST}/finished/long-gone`
        );
        expect(status).toBe(200);
        expect(body).toContain('noindex');
    });

    it('sends a renamed class to its new address', async () => {
        const { status, headers } = await get(
            `/our-classes/${NOW}/open/old-name`
        );
        expect(status).toBe(301);
        expect(headers.get('location')).toBe(
            `/our-classes/${NOW}/open/creek-walk`
        );
    });

    it.each([
        ['an unpublished class', `/our-classes/${NOW}/draft/secret-draft`],
        ['a semester that never was', '/our-classes/nope/open/creek-walk'],
        ['a path in disguise', `/our-classes/x%2F..%2F${NOW}/open/creek-walk`],
    ])('has no page for %s', async (_, path) => {
        const { status, body } = await get(path);
        expect(status).toBe(404);
        expect(body).not.toContain('Secret Draft');
    });

    it('gives search engines a sitemap', async () => {
        const { status, headers, body } = await get('/our-classes/sitemap.xml');
        expect(status).toBe(200);
        expect(headers.get('content-type')).toContain('xml');
        expect(body).toContain(`/our-classes/${NOW}/grouped/half-day</loc>`);
        expect(body).not.toContain('draft');
    });
});
