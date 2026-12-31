import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FOOTAGE, PHOTO_GROUPS, type FootagePhoto } from '../content/footage';
import { loadImage } from '../movie';
import { Notices } from '../state/notices';
import { ShownPhotoGroup } from '../state/photo-group';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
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
            <div class="slide" role="group" aria-label="Kinds of photos">
                <button
                    type="button"
                    class="pill"
                    [attr.aria-pressed]="!shown.group()"
                    (click)="shown.group.set(undefined)"
                >
                    All
                </button>
                @for (group of groups; track group.id) {
                    <button
                        type="button"
                        class="pill"
                        [attr.aria-pressed]="shown.group() === group.id"
                        (click)="shown.group.set(group.id)"
                    >
                        {{ group.name }}
                    </button>
                }
            </div>
            <p class="unseen" role="status">{{ photos().length }} photos</p>
            <div class="pictures">
                @for (photo of photos(); track photo.clip.src) {
                    <button
                        type="button"
                        class="picture"
                        [class.is-opening]="opening() === photo"
                        [attr.aria-busy]="opening() === photo"
                        (click)="use(photo)"
                    >
                        <img
                            alt=""
                            width="180"
                            height="320"
                            loading="lazy"
                            decoding="async"
                            [src]="photo.small"
                        />
                        <span>{{
                            opening() === photo ? 'Opening…' : photo.name
                        }}</span>
                    </button>
                }
            </div>
        </div>
    `,
    styles: `
        .pill[aria-pressed='true'] {
            background: var(--blue);
            color: #fff;
        }
        .pictures {
            display: grid;
            grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
            gap: 8px;
        }
        .picture {
            position: relative;
            display: flex;
            align-items: flex-end;
            aspect-ratio: 9 / 14;
            overflow: hidden;
            border-radius: 18px;
            background: var(--panel-2);
        }
        .is-opening {
            opacity: 0.6;
        }
        img {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
        }
        span {
            position: relative;
            width: 100%;
            padding: 28px 8px 10px;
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
    private readonly notices = inject(Notices);
    protected readonly shown = inject(ShownPhotoGroup);

    protected readonly project = injectProject();
    protected readonly index = injectPosition('scene');
    protected readonly groups = PHOTO_GROUPS;
    protected readonly photos = computed(() => {
        const group = this.shown.group();
        return group
            ? FOOTAGE.filter((photo) => photo.group === group)
            : FOOTAGE;
    });
    protected readonly opening = signal<FootagePhoto | undefined>(undefined);
    private isGone = false;

    constructor() {
        inject(DestroyRef).onDestroy(() => (this.isGone = true));
    }

    /** Opens the full photo first, which also keeps it for when there's no signal. */
    protected async use(photo: FootagePhoto): Promise<void> {
        this.opening.set(photo);
        const image = await loadImage(photo.clip.src);
        if (this.isGone || this.opening() !== photo) return;
        this.opening.set(undefined);
        if (!image) {
            this.notices.show(
                'That photo couldn’t be opened. Try again when you have a signal, or choose another one.'
            );
            return;
        }
        const { id } = this.project();
        this.recordings.useFootage(this.project(), this.index(), photo.clip);
        await this.router.navigate(
            ['/slingshot', id, 'film', this.index() + 1],
            {
                // So Back doesn't open the pictures again.
                replaceUrl: true,
            }
        );
    }
}
