import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FOOTAGE } from '../content/footage';
import type { PhotoClip } from '../model';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
import { cssUrl } from './parts/minute-bar.component';
import { StageBarComponent } from './parts/stage-bar.component';

@Component({
    selector: 'sol-slingshot-footage',
    imports: [StageBarComponent],
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="2"
            [back]="['/slingshot', project().id, 'film', index() + 1 + '']"
        />
        <div class="scroll">
            <h1>Mountain SOL photos</h1>
            <p>
                These photos show Mountain SOL trails and classes. You can use
                them if they fit what you are saying, and the credit appears at
                the end of your video. National Geographic looks for your own
                community, so your own scenes are usually the better choice.
            </p>
            <div class="pictures">
                @for (picture of footage; track picture.name) {
                    <button
                        type="button"
                        [style.background-image]="cssUrl(picture.clip.src)"
                        (click)="use(picture.clip)"
                    >
                        <span>{{ picture.name }}</span>
                    </button>
                }
            </div>
        </div>
    `,
    styles: `
        .pictures {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
            gap: 8px;
        }
        button {
            display: flex;
            align-items: flex-end;
            aspect-ratio: 9 / 14;
            border-radius: 18px;
            background: var(--panel-2) center / cover;
        }
        span {
            width: 100%;
            padding: 28px 8px 10px;
            border-radius: 0 0 18px 18px;
            background: linear-gradient(#0000, #000c 45%);
            font-size: 14px;
            color: #fff;
            font-weight: 700;
            line-height: 1.1;
        }
    `,
})
export class FootageComponent {
    private readonly router = inject(Router);
    private readonly recordings = inject(Recordings);

    protected readonly project = injectProject();
    protected readonly index = injectPosition('scene');
    protected readonly footage = FOOTAGE;

    protected cssUrl(address = ''): string {
        return cssUrl(address);
    }

    protected use(clip: PhotoClip): void {
        const { id } = this.project();
        this.recordings.useFootage(this.project(), this.index(), clip);
        void this.router.navigate(
            ['/slingshot', id, 'film', this.index() + 1],
            {
                // So Back doesn't open the pictures again.
                replaceUrl: true,
            }
        );
    }
}
