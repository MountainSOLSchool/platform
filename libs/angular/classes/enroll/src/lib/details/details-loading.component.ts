import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { FamilyStore } from './family.store';

/** Shown until the family's details are here, or if they can't be. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-details-loading',
    imports: [MatButton],
    template: `
        <div class="page">
            @if (store.loaded.error()) {
                <div role="alert" class="notice">
                    <h1>We couldn't load your details</h1>
                    <p>Check your connection and try again.</p>
                </div>
                <button
                    mat-stroked-button
                    type="button"
                    (click)="store.loaded.reload()"
                >
                    Try again
                </button>
            } @else {
                <p role="status">Loading your details…</p>
                <div class="placeholder" aria-hidden="true"></div>
            }
        </div>
    `,
    styleUrl: './details.css',
    styles: `
        .placeholder {
            height: 320px;
            border-radius: 18px;
            background: var(--enroll-tint);
        }
    `,
})
export class DetailsLoadingComponent {
    protected readonly store = inject(FamilyStore);
}
