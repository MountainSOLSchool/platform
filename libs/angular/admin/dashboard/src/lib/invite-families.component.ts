import { NgTemplateOutlet } from '@angular/common';
import { CdkTextareaAutosize } from '@angular/cdk/text-field';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { SolToastService } from '@sol/angular/toast';
import { schoolDay } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    GetInvitationRequest,
    GetInvitationResponse,
    GetSentInvitationsResponse,
    PastFamily,
} from '@sol/ts/firebase/api-types';
import {
    firstValueFrom,
    forkJoin,
    map,
    type Observable,
    of,
    switchMap,
} from 'rxjs';
import type { SemesterList } from './dashboard-view';
import { writeInvitation } from './invitation-email';
import {
    firstMeeting,
    hasUnclearDays,
    isOpenToFamilies,
    needsFamilies,
    shortDay,
    toStaffClass,
    type StaffClass,
    type StaffClassAnswer,
} from './staff-class';

interface FamilyGroup {
    title: string;
    /** What the title doesn't say. */
    hint?: string;
    families: Array<PastFamily>;
}

const MOST_NAMED = 3;

/** Who to invite to classes that need children, and what to say. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-invite-families',
    imports: [
        CdkTextareaAutosize,
        MatButton,
        MatFormField,
        MatInput,
        MatLabel,
        NgTemplateOutlet,
        RouterLink,
    ],
    templateUrl: './invite-families.component.html',
    styleUrl: './invite-families.component.scss',
})
export class InviteFamiliesComponent {
    readonly #functions = inject(FirebaseFunctionsService);
    readonly #toast = inject(SolToastService);
    readonly #today = schoolDay(Date.now());

    readonly #semesterId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('semesterId') ?? '')
        ),
        { initialValue: '' }
    );

    /** Set when inviting one semester's families to the next. */
    readonly #fromSemesterId = toSignal(
        inject(ActivatedRoute).queryParamMap.pipe(
            map((params) => params.get('from') ?? undefined)
        )
    );

    protected readonly mostInOneEmail = 500;
    protected readonly isSaving = signal(false);

    protected readonly page = rxResource({
        params: () => {
            const semesterId = this.#semesterId();
            return semesterId
                ? { semesterId, fromSemesterId: this.#fromSemesterId() }
                : undefined;
        },
        stream: ({ params: { semesterId, fromSemesterId } }) =>
            forkJoin({
                semesters: requestOrThrow<SemesterList>(
                    this.#functions,
                    'historicalSemesters'
                ),
                invited: requestOrThrow<{ classes: Array<StaffClassAnswer> }>(
                    this.#functions,
                    'getClassesForAdmin',
                    { semesterId }
                ).pipe(
                    map(({ classes }) =>
                        this.#toInviteTo(classes, semesterId, !!fromSemesterId)
                    ),
                    switchMap((classes) =>
                        this.#whoFits(classes, semesterId, fromSemesterId).pipe(
                            map((invitation) => ({ classes, invitation }))
                        )
                    )
                ),
                sent: requestOrThrow<GetSentInvitationsResponse>(
                    this.#functions,
                    'invitations/getSent'
                ),
            }),
    });
    readonly #answer = computed(() =>
        this.page.hasValue() ? this.page.value() : undefined
    );

    protected readonly semesterName = computed(() =>
        this.#nameOf(this.#semesterId())
    );
    protected readonly fromSemesterName = computed(() =>
        this.#nameOf(this.#fromSemesterId())
    );
    protected readonly classes = computed(
        () => this.#answer()?.invited.classes ?? []
    );
    protected readonly classNames = computed(() =>
        new Intl.ListFormat('en-US').format(
            this.classes().map(({ name }) => name)
        )
    );

    readonly #families = linkedSignal(
        () => this.#answer()?.invited.invitation.families ?? []
    );
    readonly #notLeftOut = computed(() =>
        this.#families().filter(({ isLeftOut }) => !isLeftOut)
    );
    protected readonly invited = computed(() =>
        this.#notLeftOut().filter(({ reason }) => reason !== 'noFit')
    );
    protected readonly noFit = computed(() =>
        this.#notLeftOut().filter(({ reason }) => reason === 'noFit')
    );
    protected readonly leftOut = computed(() =>
        this.#families().filter(({ isLeftOut }) => isLeftOut)
    );
    /** They come in the order to show them. */
    protected readonly groups = computed(() => {
        const groups = new Map<string, FamilyGroup>();
        for (const family of this.invited()) {
            const group = this.#groupOf(family);
            const { families } = groups.get(group.title) ?? group;
            groups.set(group.title, {
                ...group,
                families: [...families, family],
            });
        }
        return [...groups.values()];
    });

    readonly #email = computed(() =>
        writeInvitation(
            this.classes(),
            this.semesterName(),
            this.#answer()?.invited.invitation.mailingAddress ?? '',
            this.#today,
            !!this.#fromSemesterId()
        )
    );
    protected readonly subject = linkedSignal(() => this.#email().subject);
    protected readonly text = linkedSignal(() => this.#email().text);
    protected readonly hasBlank = computed(() =>
        /\[[^\]]+\]/.test(this.text())
    );

    protected readonly sent = linkedSignal(() =>
        this.#answer()?.sent.sent.find(
            ({ semesterId, fromSemesterId }) =>
                semesterId === this.#semesterId() &&
                fromSemesterId === this.#fromSemesterId()
        )
    );
    protected readonly sentOn = computed(() => {
        const sent = this.sent();
        return sent && shortDay(schoolDay(Date.parse(sent.sentAt)));
    });

    protected async copy(text: string, detail: string): Promise<void> {
        try {
            await navigator.clipboard.writeText(text);
            this.#toast.add({ severity: 'success', detail });
        } catch {
            this.#toast.add({
                severity: 'error',
                detail: "That didn't copy. Try again.",
            });
        }
    }

    protected async leaveOut(
        { email }: PastFamily,
        isLeftOut: boolean
    ): Promise<void> {
        if (!(await this.#save('leaveOut', { email, isLeftOut }))) return;
        this.#families.update((families) =>
            families.map((family) =>
                family.email === email ? { ...family, isLeftOut } : family
            )
        );
    }

    protected async markSent(isSent: boolean): Promise<void> {
        const invited = {
            semesterId: this.#semesterId(),
            fromSemesterId: this.#fromSemesterId(),
        };
        const families = this.invited().length;
        if (await this.#save('markSent', { ...invited, families, isSent })) {
            this.sent.set(
                isSent
                    ? { ...invited, families, sentAt: new Date().toISOString() }
                    : undefined
            );
        }
    }

    #toInviteTo(
        answers: ReadonlyArray<StaffClassAnswer>,
        semesterId: string,
        isOpening: boolean
    ): Array<StaffClass> {
        return answers
            .map((answer) => toStaffClass(answer, semesterId))
            .filter(
                (c) =>
                    !hasUnclearDays(c) &&
                    (isOpening
                        ? isOpenToFamilies(c, this.#today)
                        : needsFamilies(c, this.#today))
            )
            .sort(
                (a, b) =>
                    firstMeeting(a).localeCompare(firstMeeting(b)) ||
                    a.name.localeCompare(b.name)
            );
    }

    #whoFits(
        classes: ReadonlyArray<StaffClass>,
        semesterId: string,
        fromSemesterId: string | undefined
    ): Observable<GetInvitationResponse> {
        if (!classes.length) return of({ families: [], mailingAddress: '' });
        const request: GetInvitationRequest = {
            semesterId,
            fromSemesterId,
            classIds: classes.map(({ id }) => id),
        };
        return requestOrThrow<GetInvitationResponse>(
            this.#functions,
            'invitations/getInvitation',
            request
        );
    }

    #groupOf({ reason, semesterId }: PastFamily): FamilyGroup {
        switch (reason) {
            case 'closeToFinishing':
                return {
                    title: 'Close to finishing a path',
                    hint: 'One of these classes teaches a unit they still need.',
                    families: [],
                };
            case 'gradeUnknown':
                return {
                    title: 'Grade not known',
                    hint: "We don't have a birth date, so check that a class fits.",
                    families: [],
                };
            default: {
                const semester = this.#nameOf(semesterId);
                return {
                    title: semester
                        ? `In a ${semester} class`
                        : 'Enrolled in the past year',
                    families: [],
                };
            }
        }
    }

    #nameOf(semesterId: string | undefined): string {
        return (
            this.#answer()?.semesters.semesters.find(
                ({ id }) => id === semesterId
            )?.name ?? ''
        );
    }

    async #save(name: string, body: unknown): Promise<boolean> {
        this.isSaving.set(true);
        try {
            await firstValueFrom(
                requestOrThrow(this.#functions, `invitations/${name}`, body)
            );
            return true;
        } catch {
            this.#toast.add({
                severity: 'error',
                detail: "That didn't save. Try again.",
            });
            return false;
        } finally {
            this.isSaving.set(false);
        }
    }

    /** Says nothing when there's only one class it could be. */
    protected describeFit({ fits, neededClassIds }: PastFamily): string {
        const classes = this.classes();
        const names = (ids: Array<string>) =>
            new Intl.ListFormat('en-US').format(
                classes
                    .filter(({ id }) => ids.includes(id))
                    .map(({ name }) => name)
            );
        if (classes.length < 2 || !fits.length) return '';
        return [
            fits.length > MOST_NAMED
                ? `Fits ${fits.length} of ${classes.length} classes.`
                : `Fits ${names(fits)}.`,
            neededClassIds.length &&
                `Needs a unit from ${names(neededClassIds)}.`,
        ]
            .filter(Boolean)
            .join(' ');
    }

    protected readonly addresses = (
        families: ReadonlyArray<PastFamily>
    ): string =>
        families
            .map(({ name, email }) =>
                name ? `${quoteName(name)} <${email}>` : email
            )
            .join(', ');

    protected readonly describeFamilies = (count: number) =>
        count === 1 ? '1 family' : `${count} families`;
}

/** Gmail splits a name at a comma unless it's in quotes. */
const quoteName = (name: string): string =>
    /[",<>()@:;\\[\]]/.test(name) ? JSON.stringify(name) : name;
