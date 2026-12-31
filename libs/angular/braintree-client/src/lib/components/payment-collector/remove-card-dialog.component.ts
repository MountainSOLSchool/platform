import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-remove-card-dialog',
    imports: [MatButtonModule, MatDialogModule],
    template: `
        <h2 mat-dialog-title>Remove this card?</h2>
        <mat-dialog-content>
            {{ name }} won't be saved here anymore. This doesn't change anything
            you've paid for.
        </mat-dialog-content>
        <mat-dialog-actions align="end">
            <button mat-button [mat-dialog-close]="false">Keep it</button>
            <button mat-flat-button [mat-dialog-close]="true">Remove</button>
        </mat-dialog-actions>
    `,
    // px, because the app's root font size is too small for phones.
    styles: `
        mat-dialog-content {
            font-size: 16px !important;
            line-height: 1.5 !important;
        }
    `,
})
export class RemoveCardDialogComponent {
    protected readonly name = inject<string>(MAT_DIALOG_DATA);
}
