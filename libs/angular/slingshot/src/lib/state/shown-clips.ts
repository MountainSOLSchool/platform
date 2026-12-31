import { computed, Injectable, linkedSignal, signal } from '@angular/core';
import { type ClipGroup, clipsFor } from '../content/clips';

/** Where someone is in the free clips, kept for the next scene. */
@Injectable()
export class ShownClips {
    readonly ideaId = signal('');
    readonly group = signal<ClipGroup | undefined>(undefined);
    readonly search = signal('');
    /** All of them small, instead of one at a time. */
    readonly isGrid = signal(false);
    readonly clips = computed(() =>
        clipsFor(this.ideaId(), {
            group: this.group(),
            search: this.search(),
        })
    );
    /** Which clip is in front. Other clips start at the first. */
    readonly position = linkedSignal({
        source: this.clips,
        computation: () => 0,
    });
}
