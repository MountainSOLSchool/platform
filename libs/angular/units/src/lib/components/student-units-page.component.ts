import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import { StudentOakLoader } from '../student-oak-loader';
import { StudentOakComponent } from './student-oak.component';

/**
 * A student's progress through the paths, as an oak that grows. Families open it from a
 * private link without signing in, so it shows only a first name and units.
 */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatButton, MatProgressSpinner, StudentOakComponent],
    styles: [
        `
            :host {
                display: block;
                margin: -1rem;
            }
            .problem {
                padding: 1rem;
            }
            .spinner {
                margin: 2rem auto;
            }
        `,
    ],
    template: `
        @if (oak.error()) {
            <div class="problem" role="alert">
                <p>
                    We couldn't open this learning path. Check the link and your
                    connection, then try again.
                </p>
                <button mat-button type="button" (click)="oak.reload()">
                    Try again
                </button>
            </div>
        } @else if (oak.value(); as oak) {
            <sol-student-oak [oak]="oak" />
        } @else {
            <mat-spinner class="spinner" diameter="48" aria-label="Loading" />
        }
    `,
})
export class StudentUnitsPageComponent {
    private readonly loader = inject(StudentOakLoader);

    private readonly linkId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('linkId') ?? '')
        ),
        { requireSync: true }
    );

    protected readonly oak = rxResource({
        params: () => this.linkId(),
        stream: ({ params: linkId }) => this.loader.load(linkId),
    });
}
