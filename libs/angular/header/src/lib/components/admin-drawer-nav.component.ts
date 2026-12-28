import { NgTemplateOutlet } from '@angular/common';
import {
    booleanAttribute,
    ChangeDetectionStrategy,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    linkedSignal,
    viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatMenuModule } from '@angular/material/menu';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import {
    createLinksFor,
    currentPage,
    navAreasFor,
    searchPages,
} from './admin-nav-areas';

@Component({
    selector: 'sol-admin-drawer-nav',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
        NgTemplateOutlet,
        RouterLink,
        MatButtonModule,
        MatIconModule,
        MatMenuModule,
    ],
    host: { '(document:keydown)': 'focusSearch($event)' },
    styles: `
        :host {
            display: flex;
            flex-direction: column;
            height: 100%;
            font: var(--sol-text-base) var(--sol-font-body);
        }
        .search {
            position: relative;
            padding: 12px 12px 8px;
        }
        .search mat-icon {
            position: absolute;
            top: 22px;
            left: 22px;
            width: 20px;
            height: 20px;
            font-size: 20px;
            color: var(--sol-on-surface-variant);
        }
        input {
            box-sizing: border-box;
            width: 100%;
            height: 40px;
            padding: 0 12px 0 38px;
            border: 1px solid var(--sol-input-border);
            border-radius: 6px;
            background: var(--sol-surface);
            /* Anything smaller makes iPhones zoom in. */
            font: 16px var(--sol-font-body);
        }
        nav {
            flex: 1;
            min-height: 0;
            overflow-y: auto;
        }
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        .row {
            box-sizing: border-box;
            display: flex;
            align-items: center;
            gap: 12px;
            width: calc(100% - 16px);
            min-height: 44px;
            margin: 0 8px 2px;
            padding: 4px 12px;
            border: 0;
            border-radius: 6px;
            background: none;
            color: var(--sol-on-surface);
            font: inherit;
            text-align: left;
            text-decoration: none;
            cursor: pointer;
        }
        .area {
            font-size: var(--sol-text-lg);
        }
        .area .label {
            flex: 1;
        }
        .row mat-icon {
            flex: none;
            color: var(--sol-on-surface-variant);
        }
        .page {
            padding-left: 48px;
        }
        .row:hover {
            background: var(--sol-surface-variant);
        }
        .row[aria-current='page'] {
            background: #dcebd5;
            color: var(--sol-primary);
        }
        .inside,
        .row[aria-current='page'] {
            font-weight: 700;
        }
        .inside mat-icon:first-child {
            color: var(--sol-primary);
        }
        .row:focus-visible,
        input:focus-visible {
            outline: 3px solid #f6c445;
            outline-offset: -3px;
        }
        .result {
            flex-direction: column;
            align-items: flex-start;
            justify-content: center;
            gap: 0;
        }
        small {
            font-size: var(--sol-text-sm);
        }
        small,
        .none {
            color: var(--sol-on-surface-variant);
        }
        .none {
            margin: 8px 20px;
        }
        .create {
            padding: 12px;
            border-top: 1px solid var(--sol-input-border);
        }
        .create button {
            width: 100%;
        }
    `,
    template: `
        <div class="search">
            <mat-icon aria-hidden="true">search</mat-icon>
            <input
                #search
                type="search"
                placeholder="Search pages"
                aria-label="Search pages"
                [value]="words()"
                (input)="words.set(search.value)"
                (keydown.enter)="openFirstResult()"
                (keydown.escape)="clearSearch($event)"
            />
        </div>
        <nav aria-label="Admin menu">
            @if (words().trim()) {
                <ul>
                    @for (result of results(); track result.page.label) {
                        <li>
                            @if (result.page.path) {
                                <a
                                    class="row result"
                                    [routerLink]="result.page.path"
                                    (click)="words.set('')"
                                >
                                    {{ result.page.label }}
                                    @if (result.area !== result.page.label) {
                                        <small>{{ result.area }}</small>
                                    }
                                </a>
                            } @else {
                                <a
                                    class="row result"
                                    target="_blank"
                                    [href]="result.page.href"
                                    (click)="words.set('')"
                                    >{{ result.page.label }}</a
                                >
                            }
                        </li>
                    } @empty {
                        <li class="none">No pages match.</li>
                    }
                </ul>
            } @else {
                <ul>
                    @for (area of areas(); track area.label) {
                        @let first = area.pages[0];
                        @let isInside = area === currentArea();
                        @let isOpen = area.label === openArea();
                        <li>
                            <ng-template #row>
                                <mat-icon aria-hidden="true">{{
                                    area.icon
                                }}</mat-icon>
                                <span class="label">{{ area.label }}</span>
                                @if (area.pages.length > 1) {
                                    <mat-icon aria-hidden="true">{{
                                        isOpen ? 'expand_more' : 'chevron_right'
                                    }}</mat-icon>
                                }
                            </ng-template>
                            @if (first.href) {
                                <a
                                    class="row area"
                                    target="_blank"
                                    [href]="first.href"
                                >
                                    <ng-container [ngTemplateOutlet]="row" />
                                </a>
                            } @else if (area.pages.length > 1 && isOverlay()) {
                                <button
                                    type="button"
                                    class="row area"
                                    [class.inside]="isInside"
                                    [attr.aria-expanded]="isOpen"
                                    (click)="
                                        openArea.set(
                                            isOpen ? undefined : area.label
                                        )
                                    "
                                >
                                    <ng-container [ngTemplateOutlet]="row" />
                                </button>
                            } @else {
                                <a
                                    class="row area"
                                    [class.inside]="isInside"
                                    [routerLink]="first.path"
                                    [attr.aria-current]="
                                        isInside && area.pages.length === 1
                                            ? 'page'
                                            : null
                                    "
                                    [attr.aria-expanded]="
                                        area.pages.length > 1 ? isOpen : null
                                    "
                                >
                                    <ng-container [ngTemplateOutlet]="row" />
                                </a>
                            }
                            @if (isOpen && area.pages.length > 1) {
                                <ul [attr.aria-label]="area.label + ' pages'">
                                    @for (
                                        page of area.pages;
                                        track page.label
                                    ) {
                                        <li>
                                            <a
                                                class="row page"
                                                [routerLink]="page.path"
                                                [attr.aria-current]="
                                                    page === current()
                                                        ? 'page'
                                                        : null
                                                "
                                                >{{ page.label }}</a
                                            >
                                        </li>
                                    }
                                </ul>
                            }
                        </li>
                    }
                </ul>
            }
        </nav>
        @if (createLinks().length) {
            <div class="create">
                <button mat-flat-button [matMenuTriggerFor]="create">
                    <mat-icon>add</mat-icon>
                    Create
                </button>
                <mat-menu #create="matMenu" yPosition="above" class="wide-menu">
                    @for (link of createLinks(); track link.path) {
                        <a mat-menu-item [routerLink]="link.path">
                            <mat-icon>{{ link.icon }}</mat-icon>
                            <span>{{ link.label }}</span>
                        </a>
                    }
                </mat-menu>
            </div>
        }
    `,
})
export class AdminDrawerNavComponent {
    readonly #router = inject(Router);
    readonly #element = inject<ElementRef<HTMLElement>>(ElementRef);

    readonly isAdmin = input(false);
    readonly isMedicAdmin = input(false);
    readonly isFinance = input(false);
    /**
     * This menu closes when a page opens, so an area has to open in place
     * instead of going to its first page.
     */
    readonly isOverlay = input(false, { transform: booleanAttribute });

    readonly #url = toSignal(
        this.#router.events.pipe(
            filter((event) => event instanceof NavigationEnd),
            map(() => this.#router.url)
        ),
        { initialValue: this.#router.url }
    );
    readonly #access = computed(() => ({
        isAdmin: this.isAdmin(),
        isMedicAdmin: this.isMedicAdmin(),
        isFinance: this.isFinance(),
    }));
    private readonly searchBox =
        viewChild.required<ElementRef<HTMLInputElement>>('search');

    protected readonly areas = computed(() => navAreasFor(this.#access()));
    protected readonly createLinks = computed(() =>
        createLinksFor(this.#access())
    );
    protected readonly current = computed(() =>
        currentPage(this.areas(), this.#url())
    );
    protected readonly currentArea = computed(() => {
        const page = this.current();
        return page && this.areas().find(({ pages }) => pages.includes(page));
    });
    protected readonly openArea = linkedSignal<string | undefined>(() => {
        const withPages = this.areas().filter(({ pages }) => pages.length > 1);
        // Medic staff have one area; closing it would only hide it.
        return withPages.length === 1
            ? withPages[0].label
            : this.currentArea()?.label;
    });

    protected readonly words = linkedSignal({
        source: this.#url,
        computation: () => '',
    });
    protected readonly results = computed(() =>
        searchPages(this.areas(), this.words())
    );

    protected openFirstResult() {
        this.#element.nativeElement
            .querySelector<HTMLAnchorElement>('a.result')
            ?.click();
    }

    /** The first Escape clears the search; the next one closes the menu. */
    protected clearSearch(event: Event) {
        if (!this.words()) return;
        event.stopPropagation();
        this.words.set('');
    }

    protected focusSearch(event: KeyboardEvent) {
        const input = this.searchBox().nativeElement;
        const isShortcut =
            (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k';
        if (!isShortcut || input.offsetParent === null) return;
        event.preventDefault();
        input.focus();
    }
}
