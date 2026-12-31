import { Injectable, signal, type Signal } from '@angular/core';
import type { Clip } from '../model';
import { loadMedia } from '../movie';

/** Addresses for small pictures of clips. Saved photos are loaded once. */
@Injectable()
export class ClipPictures {
    private readonly saved = new Map<string, Signal<string>>();

    /** Read it in a template or `computed`: a saved photo arrives later. */
    of(clip: Clip | undefined): string {
        if (!clip) return '';
        if (clip.kind === 'video') return clip.poster;
        return clip.src ?? (clip.key ? this.photo(clip.key)() : '');
    }

    private photo(key: string): Signal<string> {
        const known = this.saved.get(key);
        if (known) return known;
        const url = signal('');
        this.saved.set(key, url);
        void loadMedia(key)
            .then((blob) => blob && url.set(URL.createObjectURL(blob)))
            .catch(() => this.saved.delete(key));
        return url;
    }
}
