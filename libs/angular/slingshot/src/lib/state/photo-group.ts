import { Injectable, signal } from '@angular/core';
import type { PhotoGroup } from '../content/footage';

/** Which Mountain SOL photos are shown, kept for the next scene. */
@Injectable()
export class ShownPhotoGroup {
    readonly group = signal<PhotoGroup | undefined>(undefined);
}
