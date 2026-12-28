import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { ClassListService } from '@sol/angular/classes/list';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import { RequestedOperatorsUtility } from '@sol/angular/request';
import { SolToastService } from '@sol/angular/toast';
import type { AudienceSelector } from '@sol/ts/firebase/api-types';
import {
    AudienceKind,
    AudienceOption,
    ContactAudiencesViewComponent,
} from './contact-audiences.view.component';
import {
    csvFileName,
    toGoogleContactsCsv,
} from '../utilities/google-contacts-csv';

@Component({
    standalone: true,
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ContactAudiencesViewComponent],
    template: `<sol-contact-audiences-view
        [kind]="kind()"
        [semesters]="semesters.value() ?? []"
        [semesterId]="semesterId()"
        [classes]="classes.value() ?? []"
        [classId]="classId()"
        [years]="years()"
        [includeAllGuardians]="includeAllGuardians()"
        [contacts]="$safeNavigationMigration(audience.value()?.contacts)"
        [totalBeforeDedupe]="audience.value()?.totalBeforeDedupe ?? 0"
        [studentsWithoutEmail]="audience.value()?.studentsWithoutEmail ?? 0"
        [loading]="audience.isLoading()"
        [audienceName]="audienceName()"
        (kindChange)="kind.set($event)"
        (semesterIdChange)="semesterId.set($event)"
        (classIdChange)="classId.set($event)"
        (yearsChange)="years.set($event)"
        (includeAllGuardiansChange)="includeAllGuardians.set($event)"
        (copyClick)="copy()"
        (downloadCsvClick)="downloadCsv()"
    ></sol-contact-audiences-view>`,
})
export class ContactAudiencesComponent {
    readonly #api = inject(MountainSolApiService);
    readonly #semesterListService = inject(ClassesSemesterListService);
    readonly #classListService = inject(ClassListService);
    readonly #toastService = inject(SolToastService);

    readonly kind = signal<AudienceKind>('semester');
    readonly years = signal(2);
    readonly includeAllGuardians = signal(false);

    readonly semesters = rxResource({
        stream: () =>
            this.#semesterListService
                .getAllSemestersWithCurrentFirst()
                .pipe(RequestedOperatorsUtility.ignoreAllStatesButLoaded()),
    });

    readonly semesterId = linkedSignal<string>(
        () => this.semesters.value()?.[0]?.id ?? ''
    );

    readonly classes = rxResource({
        // The semester id is empty until the semester list resolves, and an
        // empty one builds the path `semesters//classes`, which Firestore
        // rejects — leaving the class picker empty rather than merely late.
        params: () => {
            const semesterId = this.semesterId();
            return this.kind() === 'class' && semesterId
                ? semesterId
                : undefined;
        },
        stream: ({ params: semesterId }) =>
            this.#classListService.getClassesBySemesterIds([semesterId]).pipe(
                RequestedOperatorsUtility.ignoreAllStatesButLoaded(),
                // Grouped classes are ordinary classes that a group points at,
                // so flatten them in rather than offering groups separately.
                map(({ [semesterId]: semester }): Array<AudienceOption> =>
                    [
                        ...(semester?.classes ?? []),
                        ...(semester?.groups ?? []).flatMap(
                            ({ classes }) => classes
                        ),
                    ]
                        .map(({ id, title }) => ({ id, name: title }))
                        .sort((a, b) => a.name.localeCompare(b.name))
                )
            ),
    });

    readonly classId = linkedSignal<string>(
        () => this.classes.value()?.[0]?.id ?? ''
    );

    readonly #selector = computed((): AudienceSelector | undefined => {
        switch (this.kind()) {
            case 'allTime':
                return { type: 'allTime' };
            case 'recentYears':
                return { type: 'recentYears', years: this.years() };
            case 'semester': {
                const semesterId = this.semesterId();
                return semesterId
                    ? { type: 'semester', semesterId }
                    : undefined;
            }
            case 'class': {
                const semesterId = this.semesterId();
                const classId = this.classId();
                return semesterId && classId
                    ? { type: 'class', semesterId, classId }
                    : undefined;
            }
        }
    });

    readonly audience = rxResource({
        params: () => {
            const selector = this.#selector();
            return selector
                ? {
                      selector,
                      includeAllGuardians: this.includeAllGuardians(),
                  }
                : undefined;
        },
        stream: ({ params }) => this.#api.contactAudiences(params),
    });

    /**
     * The audience's name in an admin's terms. It becomes the Google Contacts
     * label and the download filename, so it has to read as something a person
     * would recognise in a Gmail Bcc field a season later.
     */
    readonly audienceName = computed(() => {
        switch (this.kind()) {
            case 'allTime':
                return 'All Mountain SOL Families';
            case 'recentYears': {
                const years = this.years();
                return `Enrolled in the Last ${years === 1 ? 'Year' : `${years} Years`}`;
            }
            case 'semester': {
                const name = this.semesters
                    .value()
                    ?.find(({ id }) => id === this.semesterId())?.name;
                return name ? `${name} Families` : 'Semester Families';
            }
            case 'class': {
                const name = this.classes
                    .value()
                    ?.find(({ id }) => id === this.classId())?.name;
                return name ? `${name} Families` : 'Class Families';
            }
        }
    });

    downloadCsv() {
        const contacts = this.audience.value()?.contacts ?? [];
        if (!contacts.length) {
            return;
        }

        const label = this.audienceName();
        // A BOM so Excel opens the file as UTF-8 rather than mangling accented
        // names; Google Contacts skips it.
        const blob = new Blob(
            ['\ufeff' + toGoogleContactsCsv(contacts, label)],
            { type: 'text/csv;charset=utf-8' }
        );
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = csvFileName(label);
        link.click();
        URL.revokeObjectURL(url);

        this.#toastService.add({
            severity: 'success',
            detail: `Downloaded ${contacts.length} contacts as "${label}"`,
        });
    }

    copy() {
        const contacts = this.audience.value()?.contacts ?? [];
        if (!contacts.length) {
            return;
        }

        navigator.clipboard.writeText(
            contacts
                .map(({ name, email }) =>
                    name ? `${quoteName(name)} <${email}>` : email
                )
                .join(', ')
        );

        this.#toastService.add({
            severity: 'success',
            detail: `Copied ${contacts.length} addresses — paste into Bcc`,
        });
    }
}

/** Gmail splits a name at a comma unless it's in quotes. */
const quoteName = (name: string): string =>
    /[",<>()@:;\\[\]]/.test(name) ? JSON.stringify(name) : name;
