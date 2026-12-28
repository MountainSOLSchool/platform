import { Dialog } from '@angular/cdk/dialog';
import { inject, Injectable } from '@angular/core';
import { DialogContainerComponent } from '@sol/angular/dialog';
import { map } from 'rxjs';
import { ClassEmailsDialogComponent } from '../components/class-printouts-component/class-emails.component';
import { ClassPrintoutsDisplayComponent } from '../components/class-printouts-component/class-printouts-display.component';
import { CopyClassEmailsService } from './copy-class-emails.service';

interface ClassAddress {
    classId: string;
    semesterId: string;
}

/** A class's printable forms and its parents' emails, from any staff page. */
@Injectable({ providedIn: 'root' })
export class ClassDialogsService {
    readonly #dialog = inject(Dialog);
    readonly #emails = inject(CopyClassEmailsService);

    openForms(address: ClassAddress): void {
        this.#dialog.open(ClassPrintoutsDisplayComponent, {
            container: DialogContainerComponent,
            data: { ...address, fullscreen: true },
        });
    }

    /** Emits once the emails have loaded and are on screen. */
    openEmails(address: ClassAddress, title: string) {
        return this.#emails.getClassEmails(address).pipe(
            map((emails) => {
                this.#dialog.open(ClassEmailsDialogComponent, {
                    container: DialogContainerComponent,
                    data: { emails, title, fullscreen: false },
                });
            })
        );
    }
}
