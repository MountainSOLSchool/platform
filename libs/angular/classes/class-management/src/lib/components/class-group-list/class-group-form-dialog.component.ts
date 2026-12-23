import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    signal,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { DialogRef, DIALOG_DATA } from '@angular/cdk/dialog';
import { pipe, filter, tap, switchMap, catchError, EMPTY } from 'rxjs';
import { rxMethod } from '@ngrx/signals/rxjs-interop';

import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatIconModule } from '@angular/material/icon';

import { MountainSolApiService } from '@sol/angular/firebase/api';

export interface ClassGroupFormDialogData {
    semesterId: string;
    classes: Array<{ id: string; name: string; cost: number }>;
    existingGroup?: {
        id: string;
        name: string;
        cost: number;
        classIds: string[];
    };
}

export type ClassGroupFormDialogResult = 'saved';

@Component({
    selector: 'sol-class-group-form-dialog',
    standalone: true,
    imports: [
        FormsModule,
        MatButtonModule,
        MatFormFieldModule,
        MatInputModule,
        MatProgressSpinnerModule,
        MatCheckboxModule,
        MatIconModule,
    ],
    template: `
        <div class="dialog-container">
            <h2>{{ isEditing ? 'Edit' : 'Create' }} Class Group</h2>

            <mat-form-field appearance="outline" class="full-width">
                <mat-label>Group Name</mat-label>
                <input
                    matInput
                    [ngModel]="groupName()"
                    (ngModelChange)="groupName.set($event)"
                    placeholder="e.g. Morning + Afternoon Full Day"
                    [disabled]="saving()"
                />
            </mat-form-field>

            <mat-form-field appearance="outline" class="full-width">
                <mat-label>Group Cost</mat-label>
                <span matPrefix>$&nbsp;</span>
                <input
                    matInput
                    type="number"
                    [ngModel]="groupCost()"
                    (ngModelChange)="groupCost.set($event)"
                    [disabled]="saving()"
                    min="0"
                    step="1"
                />
            </mat-form-field>

            <div class="classes-section">
                <span class="section-label" id="class-group-classes-label"
                    >Select Classes (minimum 2)</span
                >
                <div
                    class="class-list"
                    role="group"
                    aria-labelledby="class-group-classes-label"
                >
                    @for (cls of availableClasses; track cls.id) {
                        <div class="class-option">
                            <mat-checkbox
                                [checked]="selectedIds().has(cls.id)"
                                (change)="toggleClass(cls.id, $event.checked)"
                                [disabled]="saving()"
                            >
                                <span class="class-name">{{ cls.name }}</span>
                                <span class="class-cost">\${{ cls.cost }}</span>
                            </mat-checkbox>
                        </div>
                    }
                    @if (availableClasses.length === 0) {
                        <p class="no-classes">
                            No available classes. All classes are already in
                            groups.
                        </p>
                    }
                </div>
            </div>

            @if (savingsDisplay() !== null) {
                <div class="savings-info">
                    <mat-icon>local_offer</mat-icon>
                    <span>{{ savingsDisplay() }}</span>
                </div>
            }

            @if (error()) {
                <p class="error">{{ error() }}</p>
            }

            <div class="dialog-actions">
                <button mat-button (click)="close()" [disabled]="saving()">
                    Cancel
                </button>
                <button
                    mat-raised-button
                    color="primary"
                    (click)="save()"
                    [disabled]="!canSave() || saving()"
                >
                    <mat-spinner
                        diameter="20"
                        [hidden]="!saving()"
                    ></mat-spinner>
                    <span [hidden]="saving()"
                        >{{ isEditing ? 'Update' : 'Create' }} Group</span
                    >
                </button>
            </div>
        </div>
    `,
    changeDetection: ChangeDetectionStrategy.OnPush,
    styles: [
        `
            .dialog-container {
                background: white;
                padding: 1.5rem;
                border-radius: 8px;
                min-width: 450px;
            }

            h2 {
                margin: 0 0 1rem;
            }

            .full-width {
                width: 100%;
            }

            .classes-section {
                margin-bottom: 1rem;
            }

            .section-label {
                display: block;
                font-size: 14px;
                font-weight: 500;
                color: rgba(0, 0, 0, 0.6);
                margin-bottom: 8px;
            }

            .class-list {
                max-height: 250px;
                overflow-y: auto;
                border: 1px solid rgba(0, 0, 0, 0.12);
                border-radius: 4px;
                padding: 8px;
            }

            .class-option {
                display: block;
                padding: 4px 0;
            }

            .class-name {
                margin-right: 8px;
            }

            .class-cost {
                color: rgba(0, 0, 0, 0.54);
                font-size: 13px;
            }

            .no-classes {
                color: rgba(0, 0, 0, 0.54);
                text-align: center;
                padding: 1rem;
                margin: 0;
            }

            .savings-info {
                display: flex;
                align-items: center;
                gap: 8px;
                padding: 8px 12px;
                background: #e8f5e9;
                border-radius: 4px;
                margin-bottom: 1rem;
                color: #2e7d32;
                font-size: 14px;
            }

            .savings-info mat-icon {
                font-size: 20px;
                width: 20px;
                height: 20px;
            }

            .error {
                color: #c62828;
                margin: 0 0 1rem;
            }

            .dialog-actions {
                display: flex;
                justify-content: flex-end;
                gap: 8px;
                margin-top: 1rem;
            }

            .dialog-actions mat-spinner {
                display: inline-block;
            }
        `,
    ],
})
export class ClassGroupFormDialogComponent {
    readonly #dialogRef = inject(DialogRef<ClassGroupFormDialogResult>);
    readonly #api = inject(MountainSolApiService);
    readonly data = inject<ClassGroupFormDialogData>(DIALOG_DATA);

    readonly availableClasses = this.data.classes;
    readonly isEditing = !!this.data.existingGroup;

    readonly groupName = signal(this.data.existingGroup?.name ?? '');
    // Empty until staff type one, so a missed price can't make a group free.
    readonly groupCost = signal<number | null>(
        this.data.existingGroup?.cost ?? null
    );
    readonly selectedIds = signal(
        new Set(this.data.existingGroup?.classIds ?? [])
    );

    readonly saving = signal(false);
    readonly error = signal<string | null>(null);

    readonly selectedClasses = computed(() =>
        this.availableClasses.filter((c) => this.selectedIds().has(c.id))
    );

    readonly canSave = computed(() => {
        const cost = this.groupCost();
        return (
            this.groupName().trim().length > 0 &&
            cost !== null &&
            cost >= 0 &&
            this.selectedClasses().length >= 2
        );
    });

    readonly savingsDisplay = computed(() => {
        const selected = this.selectedClasses();
        const cost = this.groupCost();
        if (selected.length < 2 || cost === null || cost <= 0) return null;
        const individualTotal = selected.reduce((sum, c) => sum + c.cost, 0);
        const savings = individualTotal - cost;
        if (savings <= 0) return null;
        return `$${savings} savings vs. individual prices ($${individualTotal})`;
    });

    readonly #performSave = rxMethod<
        | {
              semesterId: string;
              groupId?: string;
              name: string;
              cost: number;
              classIds: string[];
          }
        | undefined
    >(
        pipe(
            filter((data): data is NonNullable<typeof data> => !!data),
            tap(() => {
                this.saving.set(true);
                this.error.set(null);
            }),
            switchMap((data) => {
                if (data.groupId) {
                    return this.#api
                        .updateClassGroup({
                            semesterId: data.semesterId,
                            groupId: data.groupId,
                            name: data.name,
                            cost: data.cost,
                            classIds: data.classIds,
                        })
                        .pipe(
                            tap(() => {
                                this.saving.set(false);
                                this.#dialogRef.close('saved');
                            }),
                            catchError((err) => {
                                this.saving.set(false);
                                this.error.set(
                                    err?.message || 'Failed to update group'
                                );
                                return EMPTY;
                            })
                        );
                } else {
                    return this.#api
                        .createClassGroup({
                            semesterId: data.semesterId,
                            name: data.name,
                            cost: data.cost,
                            classIds: data.classIds,
                        })
                        .pipe(
                            tap(() => {
                                this.saving.set(false);
                                this.#dialogRef.close('saved');
                            }),
                            catchError((err) => {
                                this.saving.set(false);
                                this.error.set(
                                    err?.message || 'Failed to create group'
                                );
                                return EMPTY;
                            })
                        );
                }
            })
        )
    );

    toggleClass(id: string, checked: boolean) {
        this.selectedIds.update((ids) => {
            const next = new Set(ids);
            if (checked) next.add(id);
            else next.delete(id);
            return next;
        });
    }

    close() {
        this.#dialogRef.close();
    }

    save() {
        const cost = this.groupCost();
        if (!this.canSave() || cost === null) return;

        this.#performSave({
            semesterId: this.data.semesterId,
            groupId: this.data.existingGroup?.id,
            name: this.groupName().trim(),
            cost,
            classIds: this.selectedClasses().map((c) => c.id),
        });
    }
}
