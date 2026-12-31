import { Component, input } from '@angular/core';
import { KIND_NAMES } from '../../content/neighbors';
import type { Neighbor } from '../../model';

/** Real people and groups behind a topic, each with its source. */
@Component({
    selector: 'sol-neighbors',
    template: `
        <ul>
            @for (neighbor of neighbors(); track neighbor.source.url) {
                <li>
                    <small>{{ kindNames[neighbor.kind] }}</small>
                    <b>{{ neighbor.who }}</b>
                    <span class="place">{{ neighbor.place }}</span>
                    <p>{{ neighbor.does }}</p>
                    <a
                        target="_blank"
                        rel="noopener"
                        [href]="neighbor.source.url"
                        >Source: {{ neighbor.source.name
                        }}{{ neighbor.year ? ', ' + neighbor.year : '' }}</a
                    >
                </li>
            }
        </ul>
    `,
    styles: `
        ul {
            display: grid;
            gap: 10px;
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            display: grid;
            gap: 4px;
            padding: 16px 18px 6px;
            border-radius: 18px;
            background: var(--panel);
            line-height: 1.35;
        }
        small {
            color: var(--accent);
            font-size: 14px;
            font-weight: 700;
        }
        b {
            font-size: 20px;
            line-height: 1.15;
            text-wrap: balance;
        }
        .place {
            color: var(--muted);
            font-size: 15px;
        }
        a {
            display: inline-grid;
            align-items: center;
            justify-self: start;
            min-height: 44px;
            font-size: 14px;
            font-weight: 600;
        }
    `,
})
export class NeighborsComponent {
    readonly neighbors = input.required<Neighbor[]>();
    protected readonly kindNames = KIND_NAMES;
}
