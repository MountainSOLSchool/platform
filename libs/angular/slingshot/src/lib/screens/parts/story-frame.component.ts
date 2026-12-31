import { Component, input } from '@angular/core';
import type { Figure } from '../../content/storyboards';

/** One small upright drawing, put together from figures. */
@Component({
    selector: 'sol-story-frame',
    host: { 'aria-hidden': 'true' },
    template: `
        <svg viewBox="0 0 60 80" preserveAspectRatio="xMidYMid slice">
            @for (figure of figures(); track $index) {
                <g
                    [attr.transform]="
                        'translate(' +
                        (figure.x ?? 0) +
                        ' ' +
                        (figure.y ?? 0) +
                        ') scale(' +
                        (figure.size ?? 1) +
                        ')'
                    "
                    [attr.fill]="figure.color"
                >
                    @switch (figure.name) {
                        @case ('hill') {
                            <path
                                d="M-20 56q26-16 50-6t50-6v40H-20z"
                                fill="#8fbf6f"
                            />
                        }
                        @case ('creek') {
                            <path
                                d="M-20 42q12-6 25 0t25 0 25 0 25 0v42H-20z"
                                fill="#4f9bc4"
                            />
                            <path
                                d="M4 56h14M36 70h16M10 74h10"
                                class="line"
                                stroke="#d3e9f4"
                            />
                        }
                        @case ('person') {
                            <circle cy="-22" r="9" />
                            <path d="M-15 24c0-24 3-34 15-34s15 10 15 34z" />
                        }
                        @case ('face') {
                            <circle r="25" fill="#f6c445" />
                            <circle cx="-9" cy="-4" r="3" />
                            <circle cx="9" cy="-4" r="3" />
                            <path
                                d="M-9 8q9 8 18 0"
                                class="line"
                                stroke="#14290a"
                            />
                        }
                        @case ('words') {
                            <path
                                d="M-13-9h26v17H-3l-6 6V8h-4z"
                                class="bubble"
                            />
                            <path
                                d="M-7-3H7M-7 3h9"
                                class="line"
                                stroke="#1f6891"
                            />
                        }
                        @case ('question') {
                            <path
                                d="M-13-11h26V9H-3l-6 6V9h-4z"
                                class="bubble"
                            />
                            <path
                                d="M-4-4q0-4 4-4t4 4q0 3-4 5M0 5v.1"
                                class="line"
                                stroke="#1f6891"
                            />
                        }
                        @case ('heart') {
                            <path
                                d="M0 10C-16-1-10-11-5-11q4 0 5 5 1-5 5-5C10-11 16-1 0 10z"
                                fill="#d9573f"
                            />
                        }
                        @case ('bottle') {
                            <path
                                d="M-3-14h6v5l4 5v16q0 3-3 3h-8q-3 0-3-3V-4l4-5z"
                                fill="#d3e9f4"
                                stroke="#1f6891"
                                stroke-width="1.6"
                            />
                            <path d="M-7 0H7v7H-7z" fill="#1f6891" />
                            <path d="M-4-18h8v4h-8z" fill="#d9573f" />
                        }
                        @case ('fish') {
                            <path
                                d="M-13 0q8-9 18 0l7-6v12l-7-6q-10 9-18 0z"
                                fill="#f6c445"
                            />
                            <circle cx="-7" cy="-1" r="1.4" />
                        }
                        @case ('litter') {
                            <path d="M-9 6l2-12h9l2 12z" fill="#d9573f" />
                            <path
                                d="M3 7l5-9 7 9z"
                                fill="#fff"
                                stroke="#14290a"
                            />
                        }
                        @case ('trees') {
                            <path
                                d="M-20 14l9-34 9 34zM-4 12L8-28l12 40z"
                                fill="#2f6b3c"
                            />
                            <path d="M-13 14h4v7h-4zM6 12h4v8H6z" />
                        }
                        @case ('hands') {
                            <path
                                d="M-34 22V4q14-10 24-6l4 7-10 8-10 9zM34 22V4q-14-10-24-6l-4 7 10 8 10 9z"
                                fill="#ee9a6b"
                            />
                        }
                        @case ('sprout') {
                            <path d="M0 0v-24" class="line" stroke="#2f6b3c" />
                            <path
                                d="M0-12q-14 0-14-12 14 0 14 12zM0-18q0-13 14-13 0 13-14 13z"
                                fill="#2f6b3c"
                            />
                        }
                        @case ('number') {
                            <circle r="10" fill="#1f6891" />
                            <text y="4.6">{{ figure.text }}</text>
                        }
                    }
                </g>
            }
        </svg>
    `,
    styles: `
        :host {
            display: block;
            overflow: hidden;
            border-radius: 10px;
            background: #cfe6f2;
        }
        svg {
            display: block;
            width: 100%;
            height: 100%;
            fill: #14290a;
        }
        .line {
            fill: none;
            stroke-width: 2.6;
            stroke-linecap: round;
            stroke-linejoin: round;
        }
        .bubble {
            fill: #fff;
        }
        text {
            fill: #fff;
            font-size: 13px;
            font-weight: 900;
            text-anchor: middle;
        }
    `,
})
export class StoryFrameComponent {
    readonly figures = input.required<Figure[]>();
}
