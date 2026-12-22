import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SkeletonComponent } from '@sol/angular/skeleton';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-account-loading',
    imports: [SkeletonComponent],
    template: `
        <p role="status">Loading…</p>
        @for (placeholder of [1, 2]; track placeholder) {
            <sol-skeleton width="100%" height="150px" />
        }
    `,
    styles: ':host { display: flex; flex-direction: column; gap: 16px; }',
})
export class AccountLoadingComponent {}
