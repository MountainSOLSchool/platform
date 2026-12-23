import { Functions } from '@sol/firebase/functions';
import { cleanReport } from './clean-report';
import { emailAboutError } from './email-about-error';

export const reportBrowserError = Functions.endpoint
    .publicAccess('Pages break for families who are not signed in too.')
    .handle<unknown>(async (request, response) => {
        const report = cleanReport(request.body?.data);
        if (!report) {
            response.status(400).send();
            return;
        }
        const browser = String(request.headers['user-agent'] ?? '').slice(
            0,
            200
        );
        console.warn(
            JSON.stringify({ event: 'browser_error', ...report, browser })
        );
        await emailAboutError(report, browser);
        response.send(undefined);
    });
