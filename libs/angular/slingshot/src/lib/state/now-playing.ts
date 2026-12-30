import { Injectable, signal } from '@angular/core';

/** Whichever learning video is playing. Starting one stops the other. */
@Injectable({ providedIn: 'root' })
export class NowPlaying {
    readonly player = signal<object | undefined>(undefined);

    stop(player: object): void {
        if (this.player() === player) this.player.set(undefined);
    }
}
