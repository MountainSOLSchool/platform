import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    input,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { StudentOakLoader } from '../student-oak-loader';
import { classLink } from '../utilities/class-link';
import { drawStudentOak } from '../utilities/oak-picture';
import { svgUrl } from '../utilities/svg-url';

/**
 * A child's oak at a glance. It's extra: if it can't load, the page it's on
 * still has the way to the full one.
 */
@Component({
    selector: 'sol-student-oak-preview',
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
        @if (loaded(); as oak) {
            @if (picture()?.isWorthShowing) {
                <img alt="" [src]="image()" />
            }
            <div>
                <p>
                    <b>{{ oak.stops[0].summary }}</b>
                </p>
                @if (oak.next; as next) {
                    <p>
                        <a [href]="classLink(next.openClass)">{{
                            next.openClass.title
                        }}</a>
                        is open and teaches {{ next.unit }}, which
                        {{ oak.name }} is ready for.
                    </p>
                }
            </div>
        } @else if (oak.error()) {
            <p>
                <b>{{ fallback() }}</b>
            </p>
        } @else {
            <p role="status">Loading units…</p>
        }
    `,
    styles: `
        :host {
            display: flex;
            align-items: center;
            gap: 16px;
            min-height: 142px;
        }
        img {
            flex: none;
            width: 112px;
            height: 142px;
            object-fit: contain;
            object-position: bottom;
        }
        p {
            margin: 0;
        }
        p + p {
            margin-top: 6px;
        }
        a {
            color: var(--sol-primary, #006633);
            font-weight: 700;
        }
    `,
})
export class StudentOakPreviewComponent {
    private readonly loader = inject(StudentOakLoader);

    readonly linkId = input.required<string>();
    /** What to say if the oak can't load. */
    readonly fallback = input('');

    protected readonly oak = rxResource({
        params: () => this.linkId(),
        stream: ({ params }) => this.loader.load(params),
    });
    protected readonly loaded = computed(() =>
        this.oak.hasValue() ? this.oak.value() : undefined
    );
    protected readonly picture = computed(() => {
        const oak = this.loaded();
        return oak && drawStudentOak(oak);
    });
    protected readonly image = svgUrl(() => this.picture()?.svg ?? '');
    protected readonly classLink = classLink;
}
