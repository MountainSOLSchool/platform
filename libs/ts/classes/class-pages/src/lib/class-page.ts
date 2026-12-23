import {
    describeDates,
    describeDays,
    describeGrades,
    describePrice,
    money,
    SemesterClass,
} from '@sol/classes/domain';
import { ClassStatus, classStatus } from './class-status';
import { descriptionHtml, descriptionText, shorten } from './description';
import { html, Html } from './html';
import { EMAIL, layout, LOGO } from './layout';
import { classPath, enrollPath, LISTING_PATH, ORIGIN } from './links';
import { PublishedSemester } from './published-semester';
import { classEvent, jsonLd } from './structured-data';

export const describeWhen = ({ weekday, dailyTimes }: SemesterClass): string =>
    [describeDays(weekday), dailyTimes].filter(Boolean).join(', ');

export const photoOf = ({ thumbnailUrl }: SemesterClass): string | undefined =>
    thumbnailUrl?.startsWith('https://') ? thumbnailUrl : undefined;

const NOTICES: Record<ClassStatus, string | undefined> = {
    open: undefined,
    askUs: undefined,
    full: 'This class is full.',
    closed: 'Enrollment for this class is closed.',
    over: 'This class is over.',
};

const fact = (name: string, value: string): Html | undefined =>
    value
        ? html`<div>
              <dt>${name}</dt>
              <dd>${value}</dd>
          </div>`
        : undefined;

function action(aClass: SemesterClass, status: ClassStatus): Html | undefined {
    if (status === 'open') {
        return html`<a class="button" href="${enrollPath(aClass)}">Enroll</a>`;
    }
    return status === 'askUs'
        ? html`<a class="button" href="mailto:${EMAIL}"
              >Email us about this class</a
          >`
        : undefined;
}

export function classPage(
    aClass: SemesterClass,
    semester: PublishedSemester,
    now: number
): string {
    const status = classStatus(aClass, semester.isOffered, now);
    const photo = photoOf(aClass);
    const description = aClass.description ?? '';
    const event = classEvent(aClass, status, photo ?? ORIGIN + LOGO);
    const bundles = semester.groups.filter(({ classes }) =>
        classes.some(({ id }) => id === aClass.id)
    );
    const when = describeWhen(aClass);

    return layout({
        title: `${aClass.title}, ${semester.name}`,
        heading: aClass.title,
        description: shorten(
            [
                `${describeGrades(aClass)}.`,
                when && `${when}.`,
                descriptionText(description),
            ]
                .filter(Boolean)
                .join(' '),
            155
        ),
        canonicalPath: status === 'over' ? undefined : classPath(aClass),
        image: photo,
        structuredData: event && jsonLd(event),
        action: action(aClass, status),
        content: html`
            ${
                NOTICES[status] &&
                html`<p class="notice">
                    <b>${NOTICES[status]}</b>
                    <a href="${LISTING_PATH}">See our other classes</a>
                </p>`
            }
            ${
                photo &&
                html`<img class="photo" src="${photo}" alt="${aClass.title}" />`
            }
            <dl>
                ${fact('When', when)}
                ${fact(
                    'Dates',
                    [describeDates(aClass), semester.name]
                        .filter(Boolean)
                        .join(', ')
                )}
                ${fact('Grades', describeGrades(aClass).replace(/^Grades? /, ''))}
                ${fact(
                    'Price',
                    describePrice(aClass) +
                        (aClass.paymentRange ? ', you choose' : '')
                )}
                ${fact('Where', aClass.location)}
            </dl>
            <div class="about">${descriptionHtml(description)}</div>
            ${
                status === 'open' &&
                bundles.map(
                    ({ name, cost, classes }) =>
                        html`<p>
                            Costs less with
                            ${new Intl.ListFormat('en-US').format(
                                classes
                                    .filter(({ id }) => id !== aClass.id)
                                    .map(({ title }) => title)
                            )}:
                            ${name} is ${money(cost)} for
                            ${classes.length === 2 ? 'both' : 'all'}.
                        </p>`
                )
            }
            <a class="link" href="${LISTING_PATH}">All classes</a>
        `,
    });
}
