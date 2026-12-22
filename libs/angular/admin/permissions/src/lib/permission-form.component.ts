import { DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    output,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard, MatCardContent } from '@angular/material/card';
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    checkWording,
    type PermissionDocument,
    type PermissionWording,
} from '@sol/student/domain';
import type {
    PublishPermissionRequest,
    PublishPermissionResponse,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';

type PublishState =
    | { status: 'editing' }
    | { status: 'confirming' }
    | { status: 'publishing' }
    | { status: 'error'; message: string };

/** Edits one permission. Publishing makes a new version. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-permission-form',
    imports: [
        DatePipe,
        MatButton,
        MatCard,
        MatCardContent,
        MatFormField,
        MatHint,
        MatInput,
        MatLabel,
    ],
    template: `
        <mat-card role="group" [attr.aria-label]="permission().title">
            <mat-card-content>
                <p>
                    @if (permission().publishedAt; as publishedAt) {
                        Version {{ permission().version }}, published
                        {{ publishedAt | date: 'longDate' }}
                    } @else {
                        Version {{ permission().version }}
                    }
                </p>
                <mat-form-field appearance="outline">
                    <mat-label>Title</mat-label>
                    <input
                        matInput
                        [value]="title()"
                        (input)="title.set($any($event.target).value)"
                    />
                </mat-form-field>
                @if (canWriteSummary()) {
                    <mat-form-field appearance="outline">
                        <mat-label>Short version</mat-label>
                        <textarea
                            matInput
                            rows="5"
                            [value]="summary()"
                            (input)="summary.set($any($event.target).value)"
                        ></textarea>
                        <mat-hint>One point per line</mat-hint>
                    </mat-form-field>
                }
                <mat-form-field appearance="outline">
                    <mat-label>Full text</mat-label>
                    <textarea
                        matInput
                        rows="14"
                        [value]="text()"
                        (input)="text.set($any($event.target).value)"
                    ></textarea>
                    <mat-hint>Leave a blank line between paragraphs</mat-hint>
                </mat-form-field>
                @if (errorMessage(); as message) {
                    <p class="error" role="alert">{{ message }}</p>
                }
                @if (state().status === 'confirming') {
                    <div role="alert">
                        <p>
                            Publish version {{ permission().version + 1 }}?
                            Parents who are partway through enrolling will need
                            to sign again. Anyone who already signed keeps the
                            wording they signed. This can't be undone, only
                            replaced by another version.
                        </p>
                        <button
                            mat-flat-button
                            type="button"
                            (click)="publish()"
                        >
                            Yes, publish
                        </button>
                        <button
                            mat-button
                            type="button"
                            (click)="state.set({ status: 'editing' })"
                        >
                            Keep editing
                        </button>
                    </div>
                } @else {
                    <button
                        mat-stroked-button
                        type="button"
                        [disabled]="
                            !isChanged() || state().status === 'publishing'
                        "
                        (click)="askToPublish()"
                    >
                        Publish new version
                    </button>
                }
            </mat-card-content>
        </mat-card>
    `,
    styles: `
        :host {
            display: block;
        }
        mat-form-field {
            width: 100%;
            margin-bottom: 1rem;
        }
        .error {
            color: var(--sol-error);
        }
    `,
})
export class PermissionFormComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    readonly permission = input.required<PermissionDocument>();
    readonly canWriteSummary = input(false);
    readonly published = output<PermissionDocument>();

    protected readonly title = linkedSignal(() => this.permission().title);
    protected readonly summary = linkedSignal(() =>
        this.permission().summary.join('\n')
    );
    protected readonly text = linkedSignal(() => this.permission().text);
    protected readonly state = signal<PublishState>({ status: 'editing' });
    protected readonly errorMessage = computed(() => {
        const state = this.state();
        return state.status === 'error' ? state.message : '';
    });

    private readonly wording = computed<PermissionWording>(() => ({
        title: this.title().trim(),
        summary: this.summary()
            .split('\n')
            .map((point) => point.trim())
            .filter(Boolean),
        text: this.text().trim(),
    }));
    protected readonly isChanged = computed(() => {
        const { title, summary, text } = this.permission();
        return (
            JSON.stringify(this.wording()) !==
            JSON.stringify({ title, summary, text })
        );
    });

    protected askToPublish(): void {
        const [problem] = checkWording(this.wording()).problems;
        this.state.set(
            problem
                ? {
                      status: 'error',
                      message: this.canWriteSummary()
                          ? 'Fill in the title and the full text, with 10 short points or fewer.'
                          : 'Fill in the title and the full text.',
                  }
                : { status: 'confirming' }
        );
    }

    protected async publish(): Promise<void> {
        const { id, version } = this.permission();
        this.state.set({ status: 'publishing' });
        try {
            const request: PublishPermissionRequest = {
                replaces: { id, version },
                wording: this.wording(),
            };
            const answer = await firstValueFrom(
                requestOrThrow<PublishPermissionResponse>(
                    this.functions,
                    'publishPermission',
                    request
                )
            );
            if ('problems' in answer) {
                this.state.set({
                    status: 'error',
                    message: answer.problems[0].message,
                });
                return;
            }
            this.state.set({ status: 'editing' });
            this.published.emit(answer.published);
        } catch {
            this.state.set({
                status: 'error',
                message: "We couldn't publish that. Try again.",
            });
        }
    }
}
