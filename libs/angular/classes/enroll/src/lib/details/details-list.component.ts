import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { describeSection } from './answers';
import { FamilyScreen } from './family-screens';
import { FamilyStore } from './family.store';

/** What's done and what's left. Every screen comes back here at the end. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-details-list',
    imports: [MatButton, MatIcon, RouterLink],
    template: `
        <div class="page">
            <h1>Your details</h1>
            @if (store.loaded.isLoading()) {
                <p role="status">Loading your details…</p>
                <div class="placeholder" aria-hidden="true"></div>
            } @else if (store.loaded.error()) {
                <div role="alert" class="notice">
                    <h2>We couldn't load your details</h2>
                    <p>Check your connection and try again.</p>
                </div>
                <button
                    mat-stroked-button
                    type="button"
                    (click)="store.loaded.reload()"
                >
                    Try again
                </button>
            } @else {
                <p class="intro">
                    You enter these once for all your children. Each part is
                    saved when you continue, so you can stop and come back.
                </p>
                <ul>
                    @for (entry of store.screens(); track entry.screen.id) {
                        <li class="card">
                            <div>
                                <h2>{{ entry.screen.title }}</h2>
                                @if (entry.isDone) {
                                    @for (
                                        line of summary(entry.screen);
                                        track $index
                                    ) {
                                        <p>{{ line }}</p>
                                    }
                                }
                            </div>
                            @if (entry.isDone) {
                                <span class="done">
                                    <mat-icon aria-hidden="true"
                                        >check</mat-icon
                                    >
                                    Done
                                </span>
                            }
                            <a
                                mat-button
                                [routerLink]="[
                                    '/enroll/details',
                                    entry.screen.id,
                                ]"
                                [attr.aria-label]="
                                    (entry.isDone ? 'Change: ' : 'Start: ') +
                                    entry.screen.title
                                "
                            >
                                {{ entry.isDone ? 'Change' : 'Start' }}
                            </a>
                        </li>
                    }
                </ul>
                @if (!store.nextScreen()) {
                    <p class="notice">
                        <b>That's your family done.</b> We're still building the
                        part about each child. To enroll today, use our current
                        enrollment page.
                    </p>
                }
            }
        </div>
        @if (store.loaded.hasValue()) {
            <div class="bar">
                @if (store.nextScreen(); as next) {
                    <a
                        mat-flat-button
                        [routerLink]="['/enroll/details', next.id]"
                        >Next: {{ next.title }}</a
                    >
                } @else {
                    <a mat-flat-button routerLink="/classes/enrollment"
                        >Go to current enrollment</a
                    >
                }
            </div>
        }
    `,
    styleUrl: './details.css',
    styles: `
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
        .done {
            display: flex;
            align-items: center;
            align-self: start;
            gap: 4px;
            color: var(--sol-primary);
            font-weight: 700;
        }
        .placeholder {
            height: 320px;
            border-radius: 18px;
            background: var(--enroll-tint);
        }
    `,
})
export class DetailsListComponent {
    protected readonly store = inject(FamilyStore);

    constructor() {
        // Arriving from the end of a long screen would keep its scroll position.
        window.scrollTo({ top: 0, behavior: 'instant' });
    }

    protected summary(screen: FamilyScreen): Array<string> {
        return screen.sections.flatMap((section) =>
            describeSection(section, this.store.family())
        );
    }
}
