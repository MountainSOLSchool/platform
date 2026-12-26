import {
    describeDates,
    describeGrades,
    describePrice,
    SemesterClass,
    describeWhen,
} from '@sol/classes/domain';
import { photoOf } from './class-page';
import { ClassStatus, classStatus } from './class-status';
import { html, Html } from './html';
import { EMAIL, layout } from './layout';
import { classPath, LISTING_PATH } from './links';
import { classesOf, PublishedSemester } from './published-semester';

const BADGES: Partial<Record<ClassStatus, string>> = {
    full: 'Full',
    closed: 'Enrollment closed',
};

function card(aClass: SemesterClass, status: ClassStatus): Html {
    const photo = photoOf(aClass);
    const badge = BADGES[status];
    return html`<article class="card">
        ${
            photo &&
            html`<img class="photo" src="${photo}" alt="" loading="lazy" />`
        }
        <h3><a href="${classPath(aClass)}">${aClass.title}</a></h3>
        <p>${describeWhen(aClass)}</p>
        <p class="muted">${describeDates(aClass)}</p>
        <p class="muted">
            ${describeGrades(aClass)} · ${describePrice(aClass)}
        </p>
        ${badge && html`<p class="muted badge">${badge}</p>`}
        <p class="more" aria-hidden="true">See this class</p>
    </article>`;
}

/** The classes to show and put in the sitemap: on offer now and not over. */
export const currentClasses = (
    semester: PublishedSemester,
    now: number
): Array<SemesterClass> =>
    semester.isOffered
        ? classesOf(semester).filter(
              (aClass) => classStatus(aClass, true, now) !== 'over'
          )
        : [];

const joinableFirst = (classes: Array<SemesterClass>, now: number) => {
    const rows = classes.map((aClass) => ({
        aClass,
        status: classStatus(aClass, true, now),
    }));
    const isUnavailable = ({ status }: { status: ClassStatus }) =>
        status in BADGES;
    return [
        ...rows.filter((row) => !isUnavailable(row)),
        ...rows.filter(isUnavailable),
    ];
};

export function listingPage(
    semesters: Array<PublishedSemester>,
    now: number
): string {
    const sections = semesters
        .map((semester) => ({
            semester,
            classes: currentClasses(semester, now),
        }))
        .filter(({ classes }) => classes.length > 0);
    const names = new Intl.ListFormat('en-US').format(
        sections.map(({ semester }) => semester.name)
    );

    return layout({
        title: names ? `${names} classes` : 'Classes',
        heading: 'Our classes',
        description: names
            ? `${names} classes for kids at Mountain SOL, an outdoor school in Morgantown, West Virginia. See days, grades and prices, and enroll.`
            : 'Classes for kids at Mountain SOL, an outdoor school in Morgantown, West Virginia.',
        canonicalPath: LISTING_PATH,
        content: html`
            ${sections.map(
                ({ semester, classes }) =>
                    html`<h2 id="${semester.id}">${semester.name}</h2>
                        <div class="cards">
                            ${joinableFirst(classes, now).map(
                                ({ aClass, status }) => card(aClass, status)
                            )}
                        </div>`
            )}
            ${
                sections.length === 0 &&
                html`<p>
                    No classes are open right now. Questions?
                    <a href="mailto:${EMAIL}">Email us</a>.
                </p>`
            }
        `,
    });
}
