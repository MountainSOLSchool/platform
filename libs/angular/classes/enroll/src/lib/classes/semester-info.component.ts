import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { AdditionalInfoPanel } from '@sol/classes/domain';
import { MarkdownComponent } from 'ngx-markdown';

/** The info panel staff write for a semester, closed until asked for. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-semester-info',
    imports: [MarkdownComponent],
    template: `
        @for (highlight of panel().highlightBoxes; track $index) {
            <markdown class="highlight" [data]="highlight.text" />
        }
        <details [open]="panel().isExpandedByDefault">
            <summary>{{ panel().title }}</summary>
            @if (panel().subtitle) {
                <p>{{ panel().subtitle }}</p>
            }
            @for (card of panel().infoCards; track $index) {
                <h3>{{ card.title }}</h3>
                @for (content of card.content; track $index) {
                    @if (content.type === 'text') {
                        <markdown [data]="content.text ?? ''" />
                    } @else if (content.type === 'list') {
                        <ul>
                            @for (item of content.items; track $index) {
                                <li><markdown [data]="item" /></li>
                            }
                        </ul>
                    } @else {
                        <dl>
                            @for (item of content.gridItems; track $index) {
                                <dt>{{ item.label }}</dt>
                                <dd>{{ item.value }} {{ item.description }}</dd>
                            }
                        </dl>
                    }
                }
            }
        </details>
    `,
    styles: `
        :host {
            display: block;
        }
        .highlight,
        details {
            display: block;
            padding: 12px 16px;
            border: 1px solid var(--enroll-line);
            border-radius: 14px;
        }
        .highlight {
            margin-bottom: 10px;
            border: 0;
            background: #fdf3d3;
        }
        summary {
            min-height: 32px;
            font-weight: 700;
            color: var(--sol-primary);
            cursor: pointer;
        }
        h3 {
            margin: 14px 0 4px;
            font-size: 20px !important;
        }
        ul {
            margin: 0;
            padding-left: 20px;
        }
        dt {
            font-weight: 700;
        }
        dd {
            margin: 0 0 8px;
        }
    `,
})
export class SemesterInfoComponent {
    readonly panel = input.required<AdditionalInfoPanel>();
}
