import { DOCUMENT, inject } from '@angular/core';
import type { NavigationError } from '@angular/router';

/** What Chrome, Firefox and Safari say, and Safari for a page sent instead. */
const SCRIPT_MISSING =
    /dynamically imported module|importing a module script failed|valid javascript mime type/i;
const LAST_LOAD = 'sol-loaded-after-release';
const ONCE_PER_MS = 60_000;

let isLoading = false;

/** Then the failed page is being dealt with, and isn't worth reporting. */
export const isLoadingAfterRelease = () => isLoading;

/**
 * A release replaces every script, so a tab opened before it can't get the
 * ones it hasn't needed yet, and links in it do nothing. Loading the page
 * they lead to from the server gets the new release.
 */
export function loadAfterRelease({ error, url }: NavigationError): void {
    const { location, defaultView } = inject(DOCUMENT);
    const isOnline = defaultView?.navigator.onLine ?? true;
    if (!isOnline || !SCRIPT_MISSING.test(String(error))) return;

    // If a script is broken in the new release too, don't load forever.
    const lastLoad = Number(readLastLoad(defaultView));
    if (Date.now() - lastLoad < ONCE_PER_MS) return;
    if (!saveLastLoad(defaultView)) return;
    isLoading = true;
    location.assign(url);
}

function readLastLoad(view: Window | null): string | null {
    try {
        return view?.sessionStorage.getItem(LAST_LOAD) ?? null;
    } catch {
        return null;
    }
}

/** False when the browser blocks storage: then nothing would stop a loop. */
function saveLastLoad(view: Window | null): boolean {
    try {
        view?.sessionStorage.setItem(LAST_LOAD, String(Date.now()));
        return !!view;
    } catch {
        return false;
    }
}
