import { DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    linkedSignal,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';
import { UsageCountService } from '@sol/angular/usage-counts';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    checkSignature,
    paragraphsOf,
    type PermissionDocument,
    type PermissionId,
} from '@sol/student/domain';
import type { GetPermissionsResponse } from '@sol/ts/firebase/api-types';
import { map } from 'rxjs';
import { AnswerFieldComponent } from '../details/answer-field.component';
import { DetailsLoadingComponent } from '../details/details-loading.component';
import { FamilyStore } from '../details/family.store';
import { fieldId } from '../details/field-id';
import { EnrollSteps } from '../enroll-steps';
import type { TextQuestion } from '../details/screen';
import { requestOrThrow } from '@sol/angular/request';

const NAME_QUESTION: TextQuestion = {
    path: 'signature.name',
    label: 'Sign once by typing your full name',
    autocomplete: 'name',
};

/** A short version, the full text, and one signature for every child. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-permissions-step',
    imports: [
        AnswerFieldComponent,
        DatePipe,
        DetailsLoadingComponent,
        MatButton,
        MatIcon,
        RouterLink,
    ],
    templateUrl: './permissions.component.html',
    styleUrls: ['../details/details.css', './permissions.component.css'],
})
export class PermissionsComponent {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly usageCounts = inject(UsageCountService);
    private readonly router = inject(Router);
    protected readonly store = inject(FamilyStore);
    protected readonly steps = inject(EnrollSteps);

    protected readonly nameQuestion = NAME_QUESTION;
    protected readonly paragraphsOf = paragraphsOf;

    protected readonly documents = rxResource({
        stream: () =>
            requestOrThrow<GetPermissionsResponse>(
                this.functions,
                'getPermissions'
            ).pipe(map(({ permissions }) => permissions)),
    });
    private readonly loadedDocuments = computed(() =>
        this.documents.hasValue() ? this.documents.value() : []
    );
    protected readonly hasSummaries = computed(() =>
        this.loadedDocuments().some(({ summary }) => summary.length > 0)
    );
    /** Agreeing is to these words, so new wording starts over. */
    private readonly agreed = linkedSignal<
        Array<PermissionDocument>,
        Array<PermissionId>
    >({ source: this.loadedDocuments, computation: () => [] });
    private readonly open = signal<Array<PermissionId>>([]);
    protected readonly name = signal('');

    protected readonly wasTried = signal(false);
    protected readonly isSigning = signal(false);
    protected readonly couldNotSign = signal(false);
    protected readonly hasNewWording = signal(false);

    protected readonly names = computed(() =>
        new Intl.ListFormat('en-US').format(
            this.store.going().map(({ firstName }) => firstName)
        )
    );
    protected readonly nameProblem = computed(
        () => checkSignature(this.name()).problems[0]?.message
    );
    private readonly problems = computed(() => {
        const nameProblem = this.nameProblem();
        return [
            ...this.loadedDocuments()
                .filter((document) => !this.hasAgreed(document))
                .map((document) => ({
                    id: this.agreeId(document),
                    text: `Read and agree: ${document.title}`,
                })),
            ...(nameProblem
                ? [
                      {
                          id: fieldId(NAME_QUESTION.path),
                          text: 'Type your first and last name to sign',
                      },
                  ]
                : []),
        ];
    });
    protected readonly listedProblems = computed(() =>
        this.wasTried() ? this.problems() : []
    );

    private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
    private readonly summary =
        viewChild<ElementRef<HTMLElement>>('problemSummary');

    constructor() {
        // Arriving from the end of a long list would keep its scroll position.
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    protected agreeId({ id }: PermissionDocument): string {
        return `agree-${id}`;
    }

    protected hasAgreed({ id }: PermissionDocument): boolean {
        return this.agreed().includes(id);
    }

    protected toggleAgreed({ id }: PermissionDocument): void {
        this.agreed.update((ids) => toggled(ids, id));
    }

    protected isOpen({ id }: PermissionDocument): boolean {
        return this.open().includes(id);
    }

    protected toggleText({ id }: PermissionDocument): void {
        this.open.update((ids) => toggled(ids, id));
    }

    protected goTo(id: string): void {
        document.getElementById(id)?.focus();
    }

    protected async submit(event: Event): Promise<void> {
        event.preventDefault();
        if (this.isSigning()) return;
        if (this.problems().length > 0) {
            this.wasTried.set(true);
            this.usageCounts.countEvent('enroll-permissions-errors');
            setTimeout(() => this.summary()?.nativeElement.focus());
            return;
        }
        this.couldNotSign.set(false);
        this.hasNewWording.set(false);
        this.isSigning.set(true);
        try {
            await this.sign();
        } catch {
            this.couldNotSign.set(true);
        } finally {
            this.isSigning.set(false);
        }
    }

    private async sign(): Promise<void> {
        const problems = await this.store.sign({
            name: this.name(),
            childIds: this.store.going().map(({ id }) => id),
            permissions: this.loadedDocuments().map(({ id, version }) => ({
                id,
                version,
            })),
        });
        if (problems.some(({ field }) => field === 'permissions')) {
            this.wasTried.set(false);
            this.hasNewWording.set(true);
            this.documents.reload();
        } else if (problems.length > 0) {
            // The page has checked already, so a refusal is unexpected.
            throw new Error('Refused by the server');
        } else {
            await this.router.navigate(['/enroll/pay']);
            return;
        }
        window.scrollTo({ top: 0, behavior: 'instant' });
        setTimeout(() => this.heading()?.nativeElement.focus());
    }
}

const toggled = <T>(items: Array<T>, item: T): Array<T> =>
    items.includes(item)
        ? items.filter((other) => other !== item)
        : [...items, item];
