import { html, Html } from './html';
import { LISTING_PATH, ORIGIN } from './links';
import { STYLES } from './styles';

export const LOGO = '/assets/header/sol-logo.png';
export const EMAIL = 'info@mountainsol.org';

export interface Page {
    title: string;
    heading: string;
    description: string;
    /** Left out of search results when missing. */
    canonicalPath?: string;
    /** Full address of the picture shown when the page is shared. */
    image?: string;
    structuredData?: Html;
    content: Html;
    /** Stays on screen at the bottom. */
    action?: Html;
}

const HILLS = new Html(
    `<svg aria-hidden="true" viewBox="0 0 390 170" preserveAspectRatio="xMaxYMin meet"><g fill="#fff"><circle cx="30" cy="26" r="1.4"/><circle cx="92" cy="52" r="1.1"/><circle cx="150" cy="20" r="1.5"/><circle cx="214" cy="40" r="1.1"/><circle cx="352" cy="22" r="1.4"/></g><circle cx="300" cy="66" r="44" fill="#f6c445" opacity=".28"/><circle cx="300" cy="66" r="29" fill="#f6c445"/></svg><svg aria-hidden="true" viewBox="0 0 390 170" preserveAspectRatio="none"><path d="M0 98C60 58 118 64 172 92S300 50 390 84V170H0Z" fill="#2f7a3b"/><path d="M0 122C70 92 140 106 210 124S330 98 390 118V170H0Z" fill="#1c5a2b"/><path d="M0 144C80 126 170 140 240 146S350 130 390 138V170H0Z" fill="#143300"/></svg>`
);

export const layout = (page: Page): string =>
    html`<!doctype html>
        <html lang="en">
            <head>
                <meta charset="utf-8" />
                <title>${page.title} | Mountain SOL</title>
                <meta
                    name="viewport"
                    content="width=device-width, initial-scale=1"
                />
                <meta name="description" content="${page.description}" />
                ${
                    page.canonicalPath === undefined
                        ? html`<meta name="robots" content="noindex" />`
                        : html`<link
                                  rel="canonical"
                                  href="${ORIGIN + page.canonicalPath}"
                              />
                              <meta
                                  property="og:url"
                                  content="${ORIGIN + page.canonicalPath}"
                              />`
                }
                <meta property="og:type" content="website" />
                <meta property="og:site_name" content="Mountain SOL" />
                <meta property="og:title" content="${page.title}" />
                <meta property="og:description" content="${page.description}" />
                <meta
                    property="og:image"
                    content="${page.image ?? ORIGIN + LOGO}"
                />
                <meta
                    name="twitter:card"
                    content="${page.image ? 'summary_large_image' : 'summary'}"
                />
                <link rel="icon" href="/favicon.ico" />
                <link rel="preconnect" href="https://fonts.googleapis.com" />
                <link
                    rel="preconnect"
                    href="https://fonts.gstatic.com"
                    crossorigin
                />
                <link
                    rel="stylesheet"
                    href="https://fonts.googleapis.com/css2?family=EB+Garamond:wght@600&family=Nunito+Sans:wght@400;700&display=swap"
                />
                <style>
                    ${new Html(STYLES)}
                </style>
                ${page.structuredData}
            </head>
            <body>
                <header>
                    <a href="${LISTING_PATH}">
                        <img src="${LOGO}" alt="" width="36" height="36" />
                        Mountain SOL
                    </a>
                </header>
                <main>
                    <div class="hills">
                        ${HILLS}
                        <h1>${page.heading}</h1>
                    </div>
                    <div class="content">${page.content}</div>
                    ${page.action && html`<div class="bar">${page.action}</div>`}
                </main>
                <footer>
                    <div>
                        <a href="https://www.mountainsol.org/"
                            >About Mountain SOL</a
                        >
                        <a href="mailto:${EMAIL}">${EMAIL}</a>
                    </div>
                </footer>
            </body>
        </html> `.markup;
