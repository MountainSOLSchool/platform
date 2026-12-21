import { ChangeDetectionStrategy, Component } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';

/** Stands in for the next step until sign-in is built (#391). */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-who-step',
    imports: [MatButton, RouterLink],
    template: `
        <h1>We're still building this part</h1>
        <p>
            Your classes are saved on this device. To enroll today, use our
            current enrollment page.
        </p>
        <a mat-flat-button routerLink="/classes/enrollment"
            >Go to current enrollment</a
        >
    `,
    styles: `
        :host {
            display: block;
            max-width: 640px;
            margin: 0 auto;
            padding: 24px 16px;
        }
        h1 {
            margin: 0 0 8px;
            font-size: 32px !important;
            line-height: 1.1;
        }
        p {
            margin: 0 0 20px;
            font-size: 17px;
        }
    `,
})
export class WhoComponent {}
