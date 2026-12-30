import { Component, input } from '@angular/core';
import type { ShotKind } from '../../model';

export const SHOT_NAMES: Record<ShotKind, string> = {
    wide: 'Wide shot',
    medium: 'Medium shot',
    close: 'Close-up',
    hands: 'Hands at work',
    over: 'Over the shoulder',
};

/** A small drawing of how to frame a shot. */
@Component({
    selector: 'sol-shot-picture',
    template: `<svg
        viewBox="0 0 180 320"
        preserveAspectRatio="xMidYMid slice"
        aria-hidden="true"
    >
        @switch (shot()) {
            @case ('wide') {
                <path d="M0 220l40-50 40 34 50-70 50 86v100H0z" class="land" />
                <circle cx="92" cy="216" r="7" class="gold" />
                <path d="M84 226h16v26H84z" class="gold" />
            }
            @case ('medium') {
                <path d="M0 200h180v120H0z" class="land" />
                <circle cx="90" cy="122" r="32" class="gold" />
                <path
                    d="M28 320c0-90 24-142 62-142s62 52 62 142z"
                    class="gold"
                />
            }
            @case ('close') {
                <circle cx="90" cy="160" r="76" class="gold" />
                <circle cx="64" cy="148" r="8" />
                <circle cx="116" cy="148" r="8" />
                <path
                    d="M62 186q28 22 56 0"
                    stroke="#0b0b0a"
                    stroke-width="8"
                    fill="none"
                    stroke-linecap="round"
                />
            }
            @case ('hands') {
                <path d="M0 210h180v110H0z" class="land" />
                <path
                    d="M90 236v-76M90 178c-30 0-36-20-34-34 22 0 34 12 34 34zM90 168c26 0 32-18 30-30-20 0-30 10-30 30z"
                    class="gray"
                    stroke="#b5b0a3"
                    stroke-width="7"
                />
                <path
                    d="M0 268c30-34 50-44 80-34l-12 36-68 40zM180 268c-30-34-50-44-80-34l12 36 68 40z"
                    class="gold"
                />
            }
            @case ('over') {
                <circle cx="112" cy="130" r="28" class="gold" />
                <path d="M62 260c0-60 20-92 50-92s50 32 50 92z" class="gold" />
                <path d="M0 320V196c40-20 76 20 76 124z" class="gray" />
                <circle cx="26" cy="180" r="38" class="gray" />
            }
        }
    </svg>`,
    styles: `
        :host {
            display: block;
            flex: none;
            overflow: hidden;
            width: 96px;
            height: 150px;
            border-radius: 20px;
            background: var(--panel-2);
        }
        svg {
            display: block;
            width: 100%;
            height: 100%;
            fill: #0b0b0a;
        }
        .gold {
            fill: var(--gold);
        }
        .land {
            fill: #4a463d;
        }
        .gray {
            fill: #b5b0a3;
        }
    `,
})
export class ShotPictureComponent {
    readonly shot = input.required<ShotKind>();
}
