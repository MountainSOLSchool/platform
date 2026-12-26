import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { CheckDue } from '@sol/ts/firebase/api-types';
import { money } from '../describe-class';

/** How much to write a check for, to whom, and by when. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-check-due',
    imports: [DatePipe],
    template: `
        <p>
            Send one check for <b>{{ money(amount()) }}</b> by
            <b>{{ check().dueOn | date: 'EEEE, MMMM d' }}</b
            >.
        </p>
        <p>
            Make it out to<br /><b>{{ check().payTo }}</b>
        </p>
        <p>
            Mail it to<br /><b class="address">{{ check().mailTo }}</b>
        </p>
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        p {
            margin: 0;
        }
        .address {
            white-space: pre-line;
        }
    `,
})
export class CheckDueComponent {
    readonly check = input.required<CheckDue>();
    readonly amount = input.required<number>();

    protected readonly money = money;
}
