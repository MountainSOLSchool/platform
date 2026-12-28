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
    AudienceContact,
    GetInvitationResponse,
    GetSentInvitationsResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, forkJoin, map } from 'rxjs';
import type { SemesterList } from './dashboard-view';
import { writeInvitation } from './invitation-email';
import {
    firstMeeting,
    hasUnclearDays,
    needsFamilies,
    shortDay,
    toStaffClass,
    type StaffClassAnswer,
} from './staff-class';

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

    protected readonly mostInOneEmail = 500;
    protected readonly isSaving = signal(false);

    protected readonly page = rxResource({
        params: () => this.#semesterId() || undefined,
        stream: ({ params: semesterId }) =>
            forkJoin({
                semesters: requestOrThrow<SemesterList>(
                    this.#functions,
                    'historicalSemesters'
                ),
                classes: requestOrThrow<{ classes: Array<StaffClassAnswer> }>(
                    this.#functions,
                    'getClassesForAdmin',
                    { semesterId }
                ),
                invitation: requestOrThrow<GetInvitationResponse>(
                    this.#functions,
                    'invitations/getInvitation',
                    { semesterId }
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

    protected readonly semesterName = computed(
        () =>
            this.#answer()?.semesters.semesters.find(
                ({ id }) => id === this.#semesterId()
            )?.name ?? ''
    );
    protected readonly classes = computed(() =>
        (this.#answer()?.classes.classes ?? [])
            .map((answer) => toStaffClass(answer, this.#semesterId()))
            .filter((c) => needsFamilies(c, this.#today) && !hasUnclearDays(c))
            .sort(
                (a, b) =>
                    firstMeeting(a).localeCompare(firstMeeting(b)) ||
                    a.name.localeCompare(b.name)
            )
    );
    protected readonly classNames = computed(() =>
        new Intl.ListFormat('en-US').format(
            this.classes().map(({ name }) => name)
        )
    );

    protected readonly contacts = linkedSignal(
        () => this.#answer()?.invitation.contacts ?? []
    );
    protected readonly leftOut = linkedSignal(
        () => this.#answer()?.invitation.leftOut ?? []
    );
    protected readonly addresses = computed(() =>
        this.contacts()
            .map(({ name, email }) => (name ? `${name} <${email}>` : email))
            .join(', ')
    );

    readonly #email = computed(() =>
        writeInvitation(
            this.classes(),
            this.semesterName(),
            this.#answer()?.invitation.mailingAddress ?? '',
            this.#today
        )
    );
    protected readonly subject = linkedSignal(() => this.#email().subject);
    protected readonly text = linkedSignal(() => this.#email().text);
    protected readonly hasBlank = computed(() =>
        /\[[^\]]+\]/.test(this.text())
    );

    protected readonly sent = linkedSignal(() =>
        this.#answer()?.sent.sent.find(
            ({ semesterId }) => semesterId === this.#semesterId()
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
        contact: AudienceContact,
        isLeftOut: boolean
    ): Promise<void> {
        const { email } = contact;
        if (!(await this.#save('leaveOut', { email, isLeftOut }))) return;
        const without = (contacts: Array<AudienceContact>) =>
            contacts.filter((other) => other.email !== email);
        const [from, to] = isLeftOut
            ? [this.contacts, this.leftOut]
            : [this.leftOut, this.contacts];
        from.update(without);
        to.update((contacts) => [...without(contacts), contact]);
    }

    protected async markSent(isSent: boolean): Promise<void> {
        const semesterId = this.#semesterId();
        const families = this.contacts().length;
        if (await this.#save('markSent', { semesterId, families, isSent })) {
            this.sent.set(
                isSent
                    ? { semesterId, families, sentAt: new Date().toISOString() }
                    : undefined
            );
        }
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

    protected readonly describeFamilies = (count: number) =>
        count === 1 ? '1 family' : `${count} families`;
}
