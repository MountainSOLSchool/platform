import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
} from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-dashboard-card',
    imports: [RouterLink],
    template: `
        <section [attr.aria-labelledby]="id()">
            <header>
                <h2 [id]="id()">{{ title() }}</h2>
                @if (link(); as link) {
                    <a [routerLink]="link.path">{{ link.label }}</a>
                }
            </header>
            <ng-content />
        </section>
    `,
    styles: `
        section {
            overflow: hidden;
            border: 1px solid #d5dfd0;
            border-radius: 14px;
            background: var(--sol-surface);
        }
        header {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 12px;
            min-height: 56px;
            padding: 0 18px;
            border-bottom: 1px solid #d5dfd0;
        }
        h2 {
            margin: 0;
            font-size: 24px !important;
            line-height: 1.2;
        }
        a {
            display: flex;
            align-items: center;
            min-height: 44px;
            color: var(--sol-primary);
            font-weight: 700;
        }
    `,
})
export class DashboardCardComponent {
    readonly title = input.required<string>();
    readonly link = input<{ label: string; path: string }>();

    protected readonly id = computed(
        () => `card-${this.title().toLowerCase().replace(/\W+/g, '-')}`
    );
}
