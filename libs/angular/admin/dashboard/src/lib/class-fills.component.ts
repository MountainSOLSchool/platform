import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { RouterLink } from '@angular/router';
import type { Fill } from './dashboard-view';

const SHOWN_AT_FIRST = 6;

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-class-fills',
    imports: [MatButton, RouterLink],
    template: `
        <ul>
            @for (fill of shown(); track fill.id) {
                <li>
                    <div class="top">
                        <a
                            [routerLink]="[
                                '/admin/classes/management/edit',
                                fill.id,
                            ]"
                            [queryParams]="{ semesterId: fill.semesterId }"
                            >{{ fill.name }}</a
                        >
                        <span class="count">
                            @if (fill.note; as note) {
                                <span class="note" [class]="note.look">{{
                                    note.text
                                }}</span>
                            }
                            <b>{{ fill.count }}</b>
                        </span>
                    </div>
                    @if (fill.percent !== undefined) {
                        <!-- The count beside it already says this. -->
                        <div class="bar" aria-hidden="true">
                            <div
                                [class.few]="fill.note?.look === 'few'"
                                [style.width.%]="fill.percent"
                            ></div>
                        </div>
                    }
                    <p>{{ fill.detail }}</p>
                </li>
            } @empty {
                <li>No classes are planned yet.</li>
            }
        </ul>
        @if (fills().length > shown().length) {
            <button mat-button type="button" (click)="showsAll.set(true)">
                Show all {{ fills().length }} classes
            </button>
        }
    `,
    styles: `
        :host {
            display: block;
            --mat-button-text-container-height: 44px;
        }
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            padding: 6px 18px 12px;
        }
        li + li {
            border-top: 1px solid #d5dfd0;
        }
        .top {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            justify-content: space-between;
            gap: 0 10px;
        }
        a {
            display: flex;
            align-items: center;
            min-height: 44px;
            color: inherit;
            font-weight: 700;
            text-decoration: none;
        }
        a:hover {
            text-decoration: underline;
        }
        .count {
            display: flex;
            align-items: center;
            gap: 8px;
            margin-left: auto;
        }
        .note {
            padding: 3px 10px;
            border-radius: 12px;
            background: #eef2ec;
            color: #4b5a45;
            font-size: 13px;
            font-weight: 700;
        }
        .note.full {
            background: #dcebd5;
            color: #00502a;
        }
        .note.few {
            background: var(--sol-warning-light);
            color: #8a3200;
        }
        .bar,
        .bar div {
            height: 10px;
            border-radius: 5px;
        }
        .bar {
            overflow: hidden;
            background: #e6ece3;
        }
        .bar div {
            background: var(--sol-primary);
        }
        .bar .few {
            background: #b45309;
        }
        p {
            margin: 6px 0 0;
            color: #4b5a45;
            font-size: 14px;
        }
        button {
            margin: 0 6px 8px;
        }
    `,
})
export class ClassFillsComponent {
    readonly fills = input.required<ReadonlyArray<Fill>>();

    protected readonly showsAll = signal(false);
    protected readonly shown = computed(() =>
        this.showsAll() ? this.fills() : this.fills().slice(0, SHOWN_AT_FIRST)
    );
}
