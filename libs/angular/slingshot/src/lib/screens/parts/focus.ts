import { afterNextRender, ElementRef, inject, Injector } from '@angular/core';

/**
 * For changes inside a screen that take the pressed button away: without a new
 * place for the focus, keyboards and screen readers start over at the top.
 */
export function injectFocus(): (selector: string) => void {
    const injector = inject(Injector);
    const host: HTMLElement = inject(ElementRef).nativeElement;
    return (selector) =>
        afterNextRender(
            () => {
                const target = host.querySelector<HTMLElement>(selector);
                // Headings can't take the focus unless told so.
                if (target?.matches('h1, h2')) target.tabIndex = -1;
                target?.focus({ preventScroll: true });
            },
            { injector }
        );
}
