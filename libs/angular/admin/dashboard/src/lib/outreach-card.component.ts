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
import { RouterLink } from '@angular/router';
import { requestOrThrow } from '@sol/angular/request';
import { SolToastService } from '@sol/angular/toast';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { OutreachProgress } from '@sol/ts/firebase/api-types';
import { firstValueFrom } from 'rxjs';
import { DashboardCardComponent } from './dashboard-card.component';
import type { OutreachTask } from './outreach-tasks';

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-outreach-card',
    imports: [DashboardCardComponent, MatButton, RouterLink],
    template: `
        <sol-dashboard-card title="Reaching families">
            <ul>
                @for (task of toDo(); track task.id) {
                    <li>
                        <span class="label" [class]="task.state">{{
                            task.label
                        }}</span>
                        <h3>{{ task.title }}</h3>
                        <p>{{ task.detail }}</p>
                        @if (naming() === task.id) {
                            <form (submit)="saveWho($event, task)">
                                <label>
                                    Who
                                    <input
                                        #who
                                        maxlength="60"
                                        autocomplete="off"
                                        [value]="task.who"
                                        (input)="name.set(who.value)"
                                    />
                                </label>
                                <button
                                    mat-stroked-button
                                    type="submit"
                                    [disabled]="isSaving()"
                                >
                                    Save
                                </button>
                            </form>
                        } @else {
                            <button
                                class="who"
                                type="button"
                                [attr.aria-label]="
                                    (task.who
                                        ? 'Who: ' + task.who + '. Change'
                                        : 'Choose who does it') +
                                    ': ' +
                                    task.title
                                "
                                (click)="startNaming(task)"
                            >
                                {{
                                    task.who
                                        ? 'Who: ' + task.who
                                        : 'Choose who does it'
                                }}
                            </button>
                        }
                        <div class="actions">
                            @if (task.link; as link) {
                                <a
                                    mat-stroked-button
                                    [routerLink]="link.path"
                                    [queryParams]="link.query"
                                    >{{ link.label }}</a
                                >
                            }
                            @if (task.mark) {
                                <button
                                    mat-stroked-button
                                    type="button"
                                    [attr.aria-label]="
                                        task.mark + ': ' + task.title
                                    "
                                    [disabled]="isSaving()"
                                    (click)="save(task, { isDone: true })"
                                >
                                    {{ task.mark }}
                                </button>
                            }
                        </div>
                    </li>
                }
            </ul>
            @if (done().length) {
                <details>
                    <summary>Done ({{ done().length }})</summary>
                    <ul>
                        @for (task of done(); track task.id) {
                            <li class="finished">
                                <span>{{ task.title }}</span>
                                @if (task.mark) {
                                    <button
                                        mat-button
                                        type="button"
                                        [attr.aria-label]="
                                            'Undo: ' + task.title
                                        "
                                        [disabled]="isSaving()"
                                        (click)="save(task, { isDone: false })"
                                    >
                                        Undo
                                    </button>
                                }
                            </li>
                        }
                    </ul>
                </details>
            }
        </sol-dashboard-card>
    `,
    styleUrl: './outreach-card.component.scss',
})
export class OutreachCardComponent {
    readonly #functions = inject(FirebaseFunctionsService);
    readonly #toast = inject(SolToastService);

    readonly tasks = input.required<ReadonlyArray<OutreachTask>>();
    readonly saved = output<OutreachProgress>();

    protected readonly toDo = computed(() =>
        this.tasks().filter(({ state }) => state !== 'done')
    );
    protected readonly done = computed(() =>
        this.tasks().filter(({ state }) => state === 'done')
    );
    /** The task whose person is being typed in. */
    protected readonly naming = signal<string | undefined>(undefined);
    protected readonly name = linkedSignal(
        () => this.tasks().find(({ id }) => id === this.naming())?.who ?? ''
    );
    protected readonly isSaving = signal(false);

    protected startNaming({ id }: OutreachTask): void {
        this.naming.set(id);
    }

    protected async saveWho(event: Event, task: OutreachTask): Promise<void> {
        event.preventDefault();
        if (await this.save(task, { who: this.name().trim() })) {
            this.naming.set(undefined);
        }
    }

    protected async save(
        { id, who, state }: OutreachTask,
        change: Partial<Pick<OutreachProgress, 'who' | 'isDone'>>
    ): Promise<boolean> {
        const progress = {
            taskId: id,
            who,
            isDone: state === 'done',
            ...change,
        };
        this.isSaving.set(true);
        try {
            await firstValueFrom(
                requestOrThrow(
                    this.#functions,
                    'invitations/saveProgress',
                    progress
                )
            );
            this.saved.emit(progress);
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
}
