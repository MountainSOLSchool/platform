import { classPage } from './class-page';
import { html } from './html';
import { layout } from './layout';
import { classPath, LISTING_PATH, ORIGIN, SITEMAP_PATH } from './links';
import { currentClasses, listingPage } from './listing-page';
import { classesOf, PublishedSemester } from './published-semester';

export interface ClassPageResponse {
    status: number;
    headers: Record<string, string>;
    body: string;
}

/** The hosting network keeps a page this long, so edits show soon after. */
const CACHE = 'public, max-age=300, s-maxage=600';

const page = (body: string, status = 200): ClassPageResponse => ({
    status,
    headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': CACHE,
    },
    body,
});

const redirect = (path: string, status: 301 | 302): ClassPageResponse => ({
    status,
    headers: { Location: path, 'Cache-Control': CACHE },
    body: '',
});

const notFound = (): ClassPageResponse =>
    page(
        layout({
            title: 'Class not found',
            heading: "We can't find that class",
            description: 'This class is not on offer.',
            content: html`<p>It may have been taken down.</p>
                <a class="button" href="${LISTING_PATH}">See our classes</a>`,
        }),
        404
    );

const sitemap = (
    semesters: Array<PublishedSemester>,
    now: number
): ClassPageResponse => ({
    status: 200,
    headers: {
        'Content-Type': 'application/xml; charset=utf-8',
        'Cache-Control': CACHE,
    },
    body: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${[
    LISTING_PATH,
    ...semesters
        .flatMap((semester) => currentClasses(semester, now))
        .map(classPath),
]
    .map((path) => `<url><loc>${ORIGIN}${path}</loc></url>`)
    .join('\n')}
</urlset>
`,
});

function decode(part: string): string | undefined {
    try {
        return decodeURIComponent(part);
    } catch {
        return undefined;
    }
}

/** The semester an address is about; none for the listing and the sitemap. */
export function semesterIdIn(path: string): string | undefined {
    if (path === SITEMAP_PATH || !path.startsWith(`${LISTING_PATH}/`)) {
        return undefined;
    }
    return decode(path.slice(LISTING_PATH.length + 1).split('/')[0]);
}

/**
 * Answers any address under /our-classes. Nothing here reads a database, so
 * the preview, the tests and a Cloud Function all get the same pages.
 */
export function respond(
    path: string,
    semesters: Array<PublishedSemester>,
    now: number
): ClassPageResponse {
    if (path === LISTING_PATH) return page(listingPage(semesters, now));
    if (path === `${LISTING_PATH}/`) return redirect(LISTING_PATH, 301);
    if (path === SITEMAP_PATH) return sitemap(semesters, now);
    if (!path.startsWith(`${LISTING_PATH}/`)) return notFound();

    const [semesterId, classId] = path
        .slice(LISTING_PATH.length + 1)
        .split('/')
        .map(decode);
    const semester = semesters.find(({ id }) => id === semesterId);
    if (!semester) return notFound();
    // Someone shortened the address.
    if (!classId) return redirect(`${LISTING_PATH}#${semester.id}`, 302);

    const aClass = classesOf(semester).find(({ id }) => id === classId);
    if (!aClass) return notFound();
    // The class was renamed, or the address was cut short.
    return path === classPath(aClass)
        ? page(classPage(aClass, semester, now))
        : redirect(classPath(aClass), 301);
}
