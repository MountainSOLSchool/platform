/** Serves the sample pages: `npx nx run classes-class-pages:preview`. */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { respond } from '../lib/respond';
import {
    SAMPLE_NOW,
    SAMPLE_PHOTOS,
    SAMPLE_SEMESTERS,
} from './sample-semesters';

const PORT = 4310;
const LOGO = readFileSync('libs/angular/header/src/lib/assets/sol-logo.png');
const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500"><rect width="800" height="500" fill="#a9c7d6"/><path d="M0 300 200 120 380 290 560 90 800 320V500H0Z" fill="#6b8f71"/><path d="M0 380Q400 290 800 390V500H0Z" fill="#eef3f0"/></svg>`;

createServer((request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname;
    if (path === '/assets/header/sol-logo.png') {
        response.setHeader('Content-Type', 'image/png').end(LOGO);
    } else if (path.startsWith('/photos/')) {
        response.setHeader('Content-Type', 'image/svg+xml').end(PHOTO);
    } else {
        const { status, headers, body } = respond(
            path === '/' ? '/our-classes/' : path,
            SAMPLE_SEMESTERS,
            SAMPLE_NOW
        );
        response
            .writeHead(status, { ...headers, 'Cache-Control': 'no-store' })
            .end(body.replaceAll(SAMPLE_PHOTOS, '/photos/'));
    }
}).listen(PORT, () =>
    console.log(`Sample class pages: http://localhost:${PORT}/our-classes`)
);
