import type { SemesterClass } from '@sol/classes/domain';
import { ClassStatus, toEasternDay } from './class-status';
import { descriptionText } from './description';
import { Html } from './html';
import { classPath, enrollPath, ORIGIN } from './links';

const ORGANIZATION = {
    '@type': 'EducationalOrganization',
    name: 'Mountain SOL',
    url: 'https://www.mountainsol.org/',
};

function offer(aClass: SemesterClass, status: ClassStatus) {
    const { cost, paymentRange } = aClass;
    return {
        ...(paymentRange
            ? {
                  '@type': 'AggregateOffer',
                  lowPrice: paymentRange.lowest,
                  highPrice: paymentRange.highest,
              }
            : { '@type': 'Offer', price: cost }),
        priceCurrency: 'USD',
        availability: `https://schema.org/${status === 'open' ? 'InStock' : 'SoldOut'}`,
        validThrough: toEasternDay(aClass.registrationEndMs),
        url: ORIGIN + enrollPath(aClass),
    };
}

/** schema.org data for one class. Search engines need a date and a place. */
export function classEvent(
    aClass: SemesterClass,
    status: ClassStatus,
    image: string
): object | undefined {
    const startDate = toEasternDay(aClass.startMs);
    if (!startDate || !aClass.location) return undefined;
    return {
        '@context': 'https://schema.org',
        '@type': 'EducationEvent',
        name: aClass.title,
        description: descriptionText(aClass.description ?? ''),
        startDate,
        endDate: toEasternDay(aClass.endMs) ?? startDate,
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
        eventStatus: 'https://schema.org/EventScheduled',
        location: {
            '@type': 'Place',
            name: aClass.location,
            address: aClass.location,
        },
        image: [image],
        url: ORIGIN + classPath(aClass),
        organizer: ORGANIZATION,
        ...((status === 'open' || status === 'full') && {
            offers: offer(aClass, status),
        }),
    };
}

/** `<` is escaped so text can't close the script. */
export const jsonLd = (data: object): Html =>
    new Html(
        `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`
    );
