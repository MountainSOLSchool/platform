import { Component, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CARD_SECONDS, type Project } from '../../model';
import { needsReview } from '../../state/project';
import { ClipPictures } from '../../state/clip-pictures';

/** The whole minute at a glance, each scene as wide as it is long. */
@Component({
    selector: 'sol-minute-bar',
    imports: [RouterLink],
    template: `
        @for (scene of project().scenes; track $index; let k = $index) {
            <a
                [routerLink]="['/slingshot', project().id, area(), k + 1]"
                [style.flex-grow]="scene.seconds"
                [style.background-image]="pictureOf(scene.clip)"
                [attr.aria-current]="k === current() ? 'true' : null"
                [attr.aria-label]="
                    scene.name +
                    ', ' +
                    scene.seconds +
                    ' seconds, ' +
                    stateOf(scene.clip)
                "
            >
                @if (!scene.clip) {
                    <span aria-hidden="true">{{ k + 1 }}</span>
                }
            </a>
        }
        <div class="card" [style.flex-grow]="cardSeconds"></div>
    `,
    styles: `
        :host {
            display: flex;
            gap: 3px;
            height: 54px;
        }
        a,
        .card {
            flex: 1 1 0;
            border-radius: 9px;
        }
        a {
            display: grid;
            place-items: center;
            min-width: 44px;
            background: var(--panel-2) center / cover;
            font-size: 15px;
            font-weight: 900;
            text-decoration: none;
        }
        [aria-current] {
            outline: 3px solid var(--sun);
            outline-offset: -3px;
        }
        a:focus-visible {
            outline: 3px solid var(--accent);
            outline-offset: 2px;
        }
        .card {
            background: #006633;
        }
    `,
})
export class MinuteBarComponent {
    private readonly pictures = inject(ClipPictures);

    readonly project = input.required<Project>();
    readonly current = input<number>();
    /** Which page a scene opens. */
    readonly area = input<'film' | 'voice'>('film');

    protected readonly cardSeconds = CARD_SECONDS;

    protected stateOf(clip: Project['scenes'][number]['clip']): string {
        if (!clip) return 'not filmed yet';
        return needsReview(clip) ? 'filmed, choices still to do' : 'filmed';
    }

    protected pictureOf(clip: Project['scenes'][number]['clip']): string {
        return cssUrl(this.pictures.of(clip));
    }
}

export function cssUrl(address: string): string {
    return address && `url("${address}")`;
}
