import { DOCUMENT, inject, Injectable, InjectionToken } from '@angular/core';
import { Router } from '@angular/router';
import { FIRE_FUNCTIONS } from '@sol/angular/firebase/adapter';
import { routePattern } from '@sol/angular/usage-counts';
import {
    type BrowserErrorReport,
    cleanErrorMessage,
} from '@sol/ts/firebase/api-types';

/** Off unless the app says so, which keeps local errors to ourselves. */
export const REPORT_ERRORS = new InjectionToken<boolean>('REPORT_ERRORS', {
    providedIn: 'root',
    factory: () => false,
});

const MOST_REPORTS_A_VISIT = 5;
/** The others are answers, like "that class is full". */
const BROKEN_CALL =
    /^functions\/(internal|unknown|unavailable|deadline-exceeded|data-loss)$/;

/**
 * Tells us when a page breaks for someone. What's sent is cleaned here first
 * (see `cleanErrorMessage`): never names, answers, emails, ids or addresses.
 */
@Injectable({ providedIn: 'root' })
export class ErrorReportService {
    private readonly isOn = inject(REPORT_ERRORS);
    private readonly functions = inject(FIRE_FUNCTIONS);
    private readonly router = inject(Router);
    private readonly document = inject(DOCUMENT);

    private readonly reported = new Set<string>();

    report(error: unknown): void {
        const cause = findCause(error);
        // Only errors say what broke. Without one, it was another site's
        // script, or the answer of a failed call, which is reported already.
        if (!(cause instanceof Error)) return;
        const { name, message, stack = '' } = cause;
        // "Resource completed before producing a value": `callFn` ends without
        // an answer when a call fails, and that's reported already.
        if (message.startsWith('NG0991')) return;
        const places = findPlaces(stack);
        // Browser extensions break too, in their own scripts.
        if (stack.includes('-extension://') && places.length === 0) return;
        this.send(`${name}: ${message}`, places);
    }

    reportFailedCall(functionName: string, error: unknown): void {
        const code = String((error as { code?: unknown } | null)?.code);
        if (BROKEN_CALL.test(code)) {
            this.send(`${functionName} failed with ${code.split('/')[1]}`, []);
        }
    }

    private send(message: string, places: Array<string>): void {
        const report: BrowserErrorReport = {
            message: cleanErrorMessage(message),
            page: routePattern(this.router.routerState.snapshot.root),
            places,
        };
        const key = `${report.page} ${report.message}`;
        const isOnline = this.document.defaultView?.navigator.onLine ?? true;
        if (
            !this.isOn ||
            !isOnline ||
            this.reported.has(key) ||
            this.reported.size >= MOST_REPORTS_A_VISIT
        ) {
            return;
        }
        this.reported.add(key);
        // Reporting must never be a problem of its own.
        this.functions
            .httpsCallable('reportBrowserError')(report)
            .catch(() => undefined);
    }
}

/** Zone wraps rejections, and Angular wraps what a resource failed with. */
function findCause(error: unknown): unknown {
    const inner =
        (error as { rejection?: unknown } | null)?.rejection ??
        (error instanceof Error ? error.cause : undefined);
    return inner === undefined ? error : findCause(inner);
}

/** File, line and column, without the function names or addresses around them. */
const findPlaces = (stack: string): Array<string> =>
    [...stack.matchAll(/\/([\w-]+\.js):(\d+):(\d+)/g)]
        .filter(({ index }) => !isExtension(stack, index))
        .slice(0, 5)
        .map(([, file, line, column]) => `${file}:${line}:${column}`);

const isExtension = (stack: string, index: number): boolean =>
    stack
        .slice(stack.lastIndexOf('\n', index) + 1, index)
        .includes('-extension://');
