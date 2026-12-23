import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-details-not-found',
    imports: [MatButton, RouterLink],
    template: `
        <div class="page">
            <h1>We can't find that page</h1>
            <a mat-flat-button routerLink="/enroll/details"
                >Go to your details</a
            >
        </div>
    `,
    styleUrl: './details.css',
})
export class NotFoundComponent {}
