import { DOCUMENT, inject, Injectable, signal } from '@angular/core';
import { keepStorage } from '../movie';

/** Not in TypeScript's own types: only Chrome and its relatives have it. */
interface InstallPromptEvent extends Event {
    prompt(): Promise<void>;
}

type InstallWay = 'none' | 'button' | 'iphone';

const DISMISSED = 'slingshot-install-dismissed';
const WARNED = 'slingshot-clearing-warned';

/** How to put this app on the home screen, when there's a way to. */
@Injectable()
export class InstallHint {
    private readonly window = inject(DOCUMENT).defaultView;
    private readonly found = signal<InstallWay>('none');
    private promptEvent?: InstallPromptEvent;

    private readonly warning = signal(false);

    readonly way = this.found.asReadonly();
    /** Set once, after the first recording, where the browser may clear it. */
    readonly mayClear = this.warning.asReadonly();
    readonly isApple = !!this.window && isApplePhone(this.window.navigator);

    constructor() {
        const { window } = this;
        if (!window || isInstalled(window) || hasFlag(window, DISMISSED))
            return;
        if (this.isApple) this.found.set('iphone');
        window.addEventListener('beforeinstallprompt', (event) => {
            if (hasFlag(window, DISMISSED)) return;
            event.preventDefault();
            this.promptEvent = event as InstallPromptEvent;
            this.found.set('button');
        });
        window.addEventListener('appinstalled', () => this.found.set('none'));
    }

    async install(): Promise<void> {
        await this.promptEvent?.prompt();
        // The browser allows one use of each event.
        this.promptEvent = undefined;
        this.found.set('none');
    }

    dismiss(): void {
        this.found.set('none');
        this.setFlag(DISMISSED);
    }

    async warnOnce(): Promise<void> {
        const { window } = this;
        if (!window || isInstalled(window) || hasFlag(window, WARNED)) return;
        if (await keepStorage()) return;
        this.setFlag(WARNED);
        this.warning.set(true);
    }

    hideWarning(): void {
        this.warning.set(false);
    }

    private setFlag(name: string): void {
        try {
            this.window?.localStorage.setItem(name, 'yes');
        } catch {
            // Storage can be blocked. They then see it again next time.
        }
    }
}

export function isApplePhone(navigator: Navigator): boolean {
    return (
        /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        // iPads call themselves Macs.
        (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
    );
}

function isInstalled(window: Window): boolean {
    return (
        !!window.matchMedia?.('(display-mode: standalone)').matches ||
        ('standalone' in window.navigator && !!window.navigator.standalone)
    );
}

function hasFlag(window: Window, name: string): boolean {
    try {
        return window.localStorage.getItem(name) === 'yes';
    } catch {
        return false;
    }
}
