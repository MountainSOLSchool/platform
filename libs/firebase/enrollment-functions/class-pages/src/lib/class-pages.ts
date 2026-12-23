import { respond, semesterIdIn } from '@sol/classes/class-pages';
import { onRequest } from 'firebase-functions/v2/https';
import { loadSemesters } from './load-semesters';

const answer = onRequest(async (request, response) => {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.status(405).set('Allow', 'GET, HEAD').json({});
        return;
    }
    try {
        const semesters = await loadSemesters(semesterIdIn(request.path));
        const { status, headers, body } = respond(
            request.path,
            semesters,
            Date.now()
        );
        response.status(status).set(headers).send(body);
    } catch (error) {
        console.error('Could not show a class page:', error);
        response
            .status(500)
            .set('Cache-Control', 'no-store')
            .type('text')
            .send('Something went wrong. Please try again in a minute.');
    }
});

/**
 * Public web pages, so not `Functions.endpoint`, which refuses visitors whose
 * browser sends no `Origin`. The access tests read the declared access.
 */
export const classPages = Object.assign(answer, {
    access: {
        type: 'public',
        reason: 'Pages about published classes, for families and search engines.',
    },
});
