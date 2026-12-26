import { effect, type Signal, signal } from '@angular/core';

/** An address for a drawing, so the browser can treat it as one picture. */
export function svgUrl(svg: () => string): Signal<string> {
    const address = signal('');
    effect((onCleanup) => {
        const url = URL.createObjectURL(
            new Blob([svg()], { type: 'image/svg+xml' })
        );
        address.set(url);
        onCleanup(() => URL.revokeObjectURL(url));
    });
    return address.asReadonly();
}
