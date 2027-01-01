import { Component, computed, input } from '@angular/core';

const SHAPES = {
    back: 'M15 5l-7 7 7 7',
    forward: 'M9 5l7 7-7 7',
    up: 'M5 15l7-7 7 7',
    down: 'M5 9l7 7 7-7',
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    close: 'M6 6l12 12M18 6L6 18',
    check: 'M5 13l4.5 4.5L19 7',
    play: 'M7 4l14 8-14 8z',
    stop: 'M6 6h12v12H6z',
    camera: 'M5.5 6h7a3 3 0 013 3v6a3 3 0 01-3 3h-7a3 3 0 01-3-3V9a3 3 0 013-3zM15.5 11l6-3.5v9l-6-3.5',
    picture:
        'M6 4h12a3 3 0 013 3v10a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3zM3 16l5-5 5 5 3-3 5 5',
    leaf: 'M5 19C4 9 10 4 20 4c0 10-5 16-15 15zM5 19l8-8',
    microphone:
        'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5 11a7 7 0 0014 0M12 18v3',
    turn: 'M4 9a8 8 0 0114-3l2 2M20 4v4h-4M20 15a8 8 0 01-14 3l-2-2M4 20v-4h4',
    plus: 'M12 5v14M5 12h14',
    minus: 'M5 12h14',
    shuffle:
        'M3 7h4l10 10h4M17 21l4-4-4-4M3 17h4l2.5-2.5M14 9.5L17 7h4M17 3l4 4-4 4',
    trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
};

export type IconName = keyof typeof SHAPES;

@Component({
    selector: 'sol-icon',
    template: `<svg viewBox="0 0 24 24" aria-hidden="true">
        <path [attr.d]="shape()" />
    </svg>`,
    styles: `
        :host {
            display: grid;
            flex: none;
        }
        svg {
            width: var(--icon, 24px);
            height: var(--icon, 24px);
            fill: var(--icon-fill, none);
            stroke: currentColor;
            stroke-width: var(--icon-line, 2.6);
            stroke-linecap: round;
            stroke-linejoin: round;
        }
    `,
})
export class IconComponent {
    readonly name = input.required<IconName>();
    protected readonly shape = computed(() => SHAPES[this.name()]);
}
