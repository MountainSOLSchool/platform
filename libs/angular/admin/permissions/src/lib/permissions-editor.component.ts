import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MatButton } from '@angular/material/button';
import { requestOrThrow } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { PermissionDocument } from '@sol/student/domain';
import type { GetPermissionsResponse } from '@sol/ts/firebase/api-types';
import { PermissionFormComponent } from './permission-form.component';

/** The wording parents sign, one form per permission. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-permissions-editor',
    imports: [MatButton, PermissionFormComponent],
    template: `
        <h1>Permissions</h1>
        <p>
            What parents read and sign in the new enrollment. Ask a lawyer to
            review any change.
        </p>
        <p>
            <b>The current enrollment page isn't affected.</b> It keeps its own
            wording until the new enrollment replaces it.
        </p>
        @if (wording.hasValue()) {
            @let shown = wording.value();
            @for (permission of shown.permissions; track permission.id) {
                <sol-permission-form
                    [permission]="permission"
                    [canWriteSummary]="shown.areSummariesApproved"
                    (published)="replace($event)"
                />
            }
        } @else if (wording.error()) {
            <p role="alert">We couldn't load the permissions.</p>
            <button mat-stroked-button type="button" (click)="wording.reload()">
                Try again
            </button>
        } @else {
            <p role="status">Loading…</p>
        }
    `,
    styles: `
        :host {
            display: block;
            max-width: 800px;
            margin: 2rem auto;
            padding: 0 1rem;
        }
        sol-permission-form {
            margin-top: 1.5rem;
        }
    `,
})
export class PermissionsEditorComponent {
    private readonly functions = inject(FirebaseFunctionsService);

    protected readonly wording = rxResource({
        stream: () =>
            requestOrThrow<GetPermissionsResponse>(
                this.functions,
                'getPermissions'
            ),
    });

    /** Only the published one, so edits to the other aren't lost. */
    protected replace(published: PermissionDocument): void {
        this.wording.update(
            (wording) =>
                wording && {
                    ...wording,
                    permissions: wording.permissions.map((permission) =>
                        permission.id === published.id ? published : permission
                    ),
                }
        );
    }
}
