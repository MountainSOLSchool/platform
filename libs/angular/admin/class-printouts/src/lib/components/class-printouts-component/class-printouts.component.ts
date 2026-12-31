import {
    ChangeDetectionStrategy,
    Component,
    inject,
    linkedSignal,
    OnInit,
    signal,
} from '@angular/core';
import { ClassPrintoutsViewComponent } from './class-printouts.view.component';
import { ClassPrintoutRow } from '../../models/class-printout-row.type';
import { rxResource } from '@angular/core/rxjs-interop';
import { ClassListService } from '@sol/angular/classes/list';
import { RequestedOperatorsUtility } from '@sol/angular/request';
import { catchError, filter, map, of, pipe, switchMap, tap } from 'rxjs';
import { SemesterClass, SemesterClassGroup } from '@sol/classes/domain';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { rxMethod } from '@ngrx/signals/rxjs-interop';
import { ClassDialogsService } from '../../services/class-dialogs.service';
import { ClassRosterService } from '../../services/class-roster.service';

@Component({
    template: `<sol-class-printouts-view
        [rows]="classRows.value()"
        [classIdOfEmailsBeingCopied]="
            $safeNavigationMigration(rowOfEmailsBeingCopied()?.id)
        "
        [semesters]="semesters.value()"
        [selectedSemester]="selectedSemester()"
        [expandedClassId]="expandedClassId()"
        [expandedRoster]="roster.value()"
        [rosterLoading]="roster.isLoading()"
        (selectedSemesterChange)="selectedSemesterChange($event)"
        (downloadClick)="downloadClick($event)"
        (copyEmailsClick)="copyEmailsClick($event)"
        (rowToggle)="rowToggle($event)"
    ></sol-class-printouts-view>`,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ClassPrintoutsViewComponent],
})
export class ClassPrintoutsComponent implements OnInit {
    readonly #classSemesterListService = inject(ClassesSemesterListService);
    readonly #classListService = inject(ClassListService);
    readonly #classRosterService = inject(ClassRosterService);
    readonly #classDialogs = inject(ClassDialogsService);

    readonly expandedClassId = signal<string | undefined>(undefined);

    readonly roster = rxResource({
        params: () => {
            const classId = this.expandedClassId();
            const semesterId = this.selectedSemester();
            return classId && semesterId ? { classId, semesterId } : undefined;
        },
        stream: ({ params: { classId, semesterId } }) =>
            this.#classRosterService.getClassRoster(classId, semesterId),
    });

    readonly semesters = rxResource({
        stream: () =>
            this.#classSemesterListService
                .getAllSemestersWithCurrentFirst()
                .pipe(RequestedOperatorsUtility.ignoreAllStatesButLoaded()),
    });

    readonly selectedSemester = linkedSignal<string>(
        () => this.semesters.value()?.[0]?.id ?? ''
    );

    readonly classRows = rxResource({
        // Empty until the semester list loads; undefined makes it wait.
        params: () => this.selectedSemester() || undefined,
        stream: ({ params: selectedSemester }) =>
            this.#classListService
                .getClassesBySemesterIds([selectedSemester])
                .pipe(
                    RequestedOperatorsUtility.ignoreAllStatesButLoaded(),
                    map((classesAndGroupsBySemesterId) =>
                        this.#mapToClassRows(
                            classesAndGroupsBySemesterId[selectedSemester]
                        )
                    )
                ),
    });

    readonly rowOfEmailsBeingCopied = signal<ClassPrintoutRow | undefined>(
        undefined
    );

    readonly #copyClassEmailsFor = rxMethod<ClassPrintoutRow | undefined>(
        pipe(
            filter((row): row is ClassPrintoutRow => !!row),
            switchMap((row) => {
                return this.#classDialogs
                    .openEmails(
                        {
                            classId: row.id,
                            semesterId: this.selectedSemester(),
                        },
                        row.title
                    )
                    .pipe(
                        catchError(() => of(undefined)),
                        tap(() => this.rowOfEmailsBeingCopied.set(undefined))
                    );
            })
        )
    );

    ngOnInit() {
        this.#copyClassEmailsFor(this.rowOfEmailsBeingCopied);
    }

    selectedSemesterChange(semester: string) {
        this.expandedClassId.set(undefined);
        this.selectedSemester.set(semester);
    }

    rowToggle(classId: string) {
        this.expandedClassId.update((current) =>
            current === classId ? undefined : classId
        );
    }

    copyEmailsClick(row: ClassPrintoutRow) {
        this.rowOfEmailsBeingCopied.set(row);
    }

    downloadClick(classId: string) {
        this.#classDialogs.openForms({
            classId,
            semesterId: this.selectedSemester(),
        });
    }

    #mapToClassRows({
        classes,
        groups,
    }: {
        classes: Array<SemesterClass>;
        groups: Array<SemesterClassGroup>;
    }): Array<ClassPrintoutRow> {
        const allClasses = [
            ...classes,
            ...groups.flatMap(({ classes }) => classes),
        ];
        return allClasses.map((c) => {
            const start = new Date(c.startMs).toLocaleDateString();
            const end = new Date(c.endMs).toLocaleDateString();
            return {
                id: c.id,
                title: c.title,
                enrolledCount: String(c.enrolledCount),
                start,
                end,
            };
        });
    }
}
