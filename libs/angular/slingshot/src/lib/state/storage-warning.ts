import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { keepStorage } from '../movie';

const WARNED = 'slingshot-clearing-warned';

/** Browsers may clear a page's work, so students hear about it once. */
@Injectable()
export class StorageWarning {
    private readonly window = inject(DOCUMENT).defaultView;
    private readonly isOpen = signal(false);

    readonly isShown = this.isOpen.asReadonly();
    readonly isApple = !!this.window && isApplePhone(this.window.navigator);

    /** After a recording: that's when there's something to lose. */
    async showOnce(): Promise<void> {
        const { window } = this;
        if (!window || hasFlag(window)) return;
        if (await keepStorage()) return;
        try {
            window.localStorage.setItem(WARNED, 'yes');
        } catch {
            // Storage can be blocked. They then see it again next time.
        }
        this.isOpen.set(true);
    }

    hide(): void {
        this.isOpen.set(false);
    }
}

export function isApplePhone(navigator: Navigator): boolean {
    return (
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        // iPads call themselves Macs.
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    );
}

function hasFlag(window: Window): boolean {
    try {
        return window.localStorage.getItem(WARNED) === 'yes';
    } catch {
        return false;
    }
}
