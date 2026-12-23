import { DOCUMENT, inject, Injectable, InjectionToken } from '@angular/core';
import { ActivatedRouteSnapshot, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

/** GoatCounter `/count` address. Empty turns counting off. */
export const USAGE_COUNT_URL = new InjectionToken<string>('USAGE_COUNT_URL', {
    providedIn: 'root',
    factory: () => '',
});

/**
 * Anonymous usage counts, with no cookies and nothing stored per person.
 *
 * The counts go straight to GoatCounter's documented endpoint instead of
 * through its script, so no third-party code runs on pages holding children's
 * details. Only fixed names may be sent: never ids, emails, names or anything
 * typed.
 *
 * https://www.goatcounter.com/help/pixel
 */
@Injectable({ providedIn: 'root' })
export class UsageCountService {
    private readonly url = inject(USAGE_COUNT_URL);
    private readonly router = inject(Router);
    private readonly document = inject(DOCUMENT);

    private isFirstPage = true;

    /** Called once at startup; keeps counting for the life of the app. */
    countPages(): void {
        if (!this.url) return;
        this.router.events
            .pipe(filter((event) => event instanceof NavigationEnd))
            .subscribe(() => {
                const path = routePattern(
                    this.router.routerState.snapshot.root
                );
                // Staff pages would drown out families.
                if (!/^\/(admin|medic\/admin)(\/|$)/.test(path)) {
                    this.send({ p: path, r: this.referringSite() });
                }
                this.isFirstPage = false;
            });
    }

    countEvent(name: string): void {
        this.send({ p: name, e: 'true' });
    }

    private send(params: Record<string, string>): void {
        const window = this.document.defaultView;
        if (!this.url || !window) return;
        const query = new URLSearchParams({
            ...params,
            s: String(window.screen.width),
            rnd: Math.random().toString(36).slice(2, 7),
        });
        window.navigator.sendBeacon?.(`${this.url}?${query}`);
    }

    /** The other site's origin only: its full address could hold private data. */
    private referringSite(): string {
        const { referrer, location } = this.document;
        if (!this.isFirstPage || !referrer) return '';
        try {
            const { origin } = new URL(referrer);
            return origin === location.origin ? '' : origin;
        } catch {
            // `URL.canParse` would do, but iOS before 17 doesn't have it.
            return '';
        }
    }
}

/** `/classes/enrollment/addendum/:enrollmentId`, never the real id. */
export function routePattern(root: ActivatedRouteSnapshot): string {
    const parts: Array<string> = [];
    for (
        let route: ActivatedRouteSnapshot | null = root;
        route;
        route = route.firstChild
    ) {
        if (route.routeConfig?.path) parts.push(route.routeConfig.path);
    }
    return `/${parts.join('/')}`;
}
