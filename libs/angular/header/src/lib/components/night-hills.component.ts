import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The hills, moon and stars from the Mountain SOL logo, behind page titles. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-night-hills',
    template: `
        <svg
            aria-hidden="true"
            viewBox="0 0 390 170"
            preserveAspectRatio="xMaxYMin meet"
        >
            <g fill="#fff">
                <circle cx="30" cy="26" r="1.4" />
                <circle cx="92" cy="52" r="1.1" />
                <circle cx="150" cy="20" r="1.5" />
                <circle cx="214" cy="40" r="1.1" />
                <circle cx="352" cy="22" r="1.4" />
            </g>
            <circle cx="300" cy="66" r="44" fill="#f6c445" opacity=".28" />
            <circle cx="300" cy="66" r="29" fill="#f6c445" />
        </svg>
        <svg
            aria-hidden="true"
            viewBox="0 0 390 170"
            preserveAspectRatio="none"
        >
            <path
                d="M0 98C60 58 118 64 172 92S300 50 390 84V170H0Z"
                fill="#2f7a3b"
            />
            <path
                d="M0 122C70 92 140 106 210 124S330 98 390 118V170H0Z"
                fill="#1c5a2b"
            />
            <path
                d="M0 144C80 126 170 140 240 146S350 130 390 138V170H0Z"
                fill="#143300"
            />
        </svg>
        <div><ng-content /></div>
    `,
    styles: `
        :host {
            display: block;
            position: relative;
            height: 170px;
            overflow: hidden;
            color: #fff;
            background: linear-gradient(#17254d, #1f6076);
        }
        svg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
        }
        div {
            position: absolute;
            inset: auto 16px 14px;
        }
    `,
})
export class NightHillsComponent {}
