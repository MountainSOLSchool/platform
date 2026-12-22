import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import type { FamilySection } from '@sol/student/domain';
import { describeSection } from './answers';
import { describeChild } from './child-screens';
import { DetailsLoadingComponent } from './details-loading.component';
import { DetailsEntry, FamilyStore } from './family.store';

/** What's done and what's left. Every screen comes back here at the end. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-details-list',
    imports: [
        DetailsLoadingComponent,
        MatButton,
        MatIcon,
        NgTemplateOutlet,
        RouterLink,
    ],
    template: `
        @if (!store.loaded.hasValue()) {
            <sol-details-loading />
        } @else {
            <div class="page">
                <h1>Your details</h1>
                <p class="intro">
                    We save as you go, so you can stop and come back on any
                    device.
                </p>
                <h2>Your family</h2>
                <ng-container
                    *ngTemplateOutlet="
                        list;
                        context: { $implicit: store.familyEntries() }
                    "
                />
                @for (group of store.childEntries(); track group.child.id) {
                    <h2>{{ group.child.firstName }}</h2>
                    <ng-container
                        *ngTemplateOutlet="
                            list;
                            context: { $implicit: group.entries }
                        "
                    />
                }
                @if (!store.nextEntry() && store.going().length > 0) {
                    <p class="notice">
                        <b>That's everything we need to know.</b> We're still
                        building permissions and payment here. To enroll today,
                        use our current enrollment page.
                    </p>
                }
            </div>
            <div class="bar">
                @if (store.nextEntry(); as next) {
                    <a mat-flat-button [routerLink]="next.link"
                        >Next: {{ next.screen.title }}</a
                    >
                } @else if (store.going().length === 0) {
                    <a mat-flat-button routerLink="/enroll/who"
                        >Next: choose who's going</a
                    >
                } @else {
                    <a mat-flat-button routerLink="/classes/enrollment"
                        >Go to current enrollment</a
                    >
                }
            </div>
        }

        <ng-template #list let-entries>
            <ul>
                @for (entry of asEntries(entries); track entry.screen.key) {
                    <li class="card">
                        <div>
                            <h3>{{ entry.screen.title }}</h3>
                            @if (entry.isDone) {
                                @for (line of summary(entry); track $index) {
                                    <p>{{ line }}</p>
                                }
                            }
                        </div>
                        @if (entry.hasUnfinished) {
                            <span class="started">Not saved yet</span>
                        } @else if (entry.isDone) {
                            <span class="done">
                                <mat-icon aria-hidden="true">check</mat-icon>
                                Done
                            </span>
                        }
                        <a
                            mat-button
                            [routerLink]="entry.link"
                            [attr.aria-label]="
                                action(entry) + ': ' + entry.screen.title
                            "
                        >
                            {{ action(entry) }}
                        </a>
                    </li>
                }
            </ul>
        </ng-template>
    `,
    styleUrl: './details.css',
    styles: `
        h2 {
            margin-top: 8px;
        }
        h3 {
            margin: 0;
            font: 600 20px/1.2 var(--sol-font-heading);
        }
        ul {
            display: flex;
            flex-direction: column;
            gap: 12px;
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            display: grid;
            grid-template-columns: minmax(0, 1fr) auto;
            align-items: center;
            gap: 4px 12px;
        }
        li a {
            justify-self: start;
            margin-left: -12px;
        }
        li div:only-of-type:not(:has(p)) + a {
            margin: 0 -8px 0 0;
        }
        .done,
        .started {
            display: flex;
            align-items: center;
            align-self: start;
            gap: 4px;
            color: var(--sol-primary);
            font-weight: 700;
        }
        .started {
            color: var(--enroll-ink);
        }
    `,
})
export class DetailsListComponent {
    protected readonly store = inject(FamilyStore);

    constructor() {
        // Arriving from the end of a long screen would keep its scroll position.
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    /** Templates passed around lose their types. */
    protected asEntries(entries: Array<DetailsEntry>): Array<DetailsEntry> {
        return entries;
    }

    protected action({ isDone, hasUnfinished }: DetailsEntry): string {
        return hasUnfinished ? 'Finish' : isDone ? 'Change' : 'Start';
    }

    protected summary({ screen, child }: DetailsEntry): Array<string> {
        return child
            ? describeChild(screen.id, child.details)
            : screen.sections.flatMap((section) =>
                  describeSection(section as FamilySection, this.store.family())
              );
    }
}
