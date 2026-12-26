import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
} from '@angular/core';
import { StudentInfoService } from '../services/student-info.service';
import { DomSanitizer } from '@angular/platform-browser';
import { rxResource } from '@angular/core/rxjs-interop';

@Component({
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
    template: `
        @if (sheetUrl(); as url) {
            <button mat-stroked-button type="button" (click)="print()">
                <mat-icon>print</mat-icon>
                Print
            </button>
            <iframe title="Info sheet" [src]="url"></iframe>
        } @else {
            <mat-progress-spinner mode="indeterminate" diameter="50" />
        }
    `,
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            align-items: flex-start;
            gap: 12px;
            height: 100%;
            box-sizing: border-box;
        }
        iframe {
            flex: 1;
            width: 100%;
            min-height: 60vh;
            border: 1px solid #d5dfd0;
            border-radius: 12px;
        }
        mat-progress-spinner {
            margin: auto;
        }
    `,
})
export class StudentInfoDisplayComponent {
    readonly #data = inject<{
        studentId: string;
        title: string;
    }>(DIALOG_DATA);

    readonly #studentInfoService = inject(StudentInfoService);
    readonly #dialogRef = inject(DialogRef);
    readonly sanitize = inject(DomSanitizer);

    readonly infoSheet = rxResource({
        stream: () =>
            this.#studentInfoService.getStudentInfoSheet(this.#data.studentId),
    });

    /** Made once, or the frame would load again whenever anything changed. */
    protected readonly sheetUrl = computed(() => {
        const sheet = this.infoSheet.value();
        return (
            sheet &&
            this.sanitize.bypassSecurityTrustResourceUrl(
                URL.createObjectURL(
                    new Blob([sheet.html], { type: 'text/html' })
                )
            )
        );
    });

    print() {
        const infoSheetValue = this.infoSheet.value();
        if (infoSheetValue) {
            const win = window.open('', '_blank');
            win?.document.write(infoSheetValue.html);
            win?.document.close();
            win?.print();
            win?.close();
        }
    }

    close() {
        this.#dialogRef.close();
    }
}
