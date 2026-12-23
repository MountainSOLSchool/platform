import {
    type BrowserErrorReport,
    cleanErrorMessage,
} from '@sol/ts/firebase/api-types';

const PAGE = /^\/[a-zA-Z\d/:*-]{0,100}$/;
const PLACE = /^[\w-]{1,60}\.js:\d{1,7}:\d{1,7}$/;

/** Anyone can call this, so only what a real report could hold gets through. */
export function cleanReport(data: unknown): BrowserErrorReport | undefined {
    const { message, page, places } = (data ??
        {}) as Partial<BrowserErrorReport>;
    if (typeof message !== 'string' || typeof page !== 'string') {
        return undefined;
    }
    const cleaned = cleanErrorMessage(message);
    if (!cleaned || !PAGE.test(page) || !Array.isArray(places)) {
        return undefined;
    }
    return {
        message: cleaned,
        page,
        places: places
            .slice(0, 5)
            .filter((place) => typeof place === 'string' && PLACE.test(place)),
    };
}
