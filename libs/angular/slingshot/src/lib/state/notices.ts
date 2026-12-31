import { Injectable, signal } from '@angular/core';

/** One short message at a time, shown over the screen and read aloud. */
@Injectable()
export class Notices {
    private readonly current = signal('');
    private shownAt = 0;
    private timer?: ReturnType<typeof setTimeout>;

    readonly text = this.current.asReadonly();

    show(text: string): void {
        clearTimeout(this.timer);
        this.current.set(text);
        this.shownAt = Date.now();
        this.timer = setTimeout(
            () => this.current.set(''),
            Math.max(5000, text.length * 75)
        );
    }

    hide(): void {
        this.current.set('');
    }

    /** On a new screen, only what was said on the way there still matters. */
    hideOld(): void {
        if (Date.now() - this.shownAt > 1000) this.hide();
    }

    showError(error: unknown, otherwise: string): void {
        this.show(isWordedForPeople(error) ? error.message : otherwise);
    }
}

/** The movie code's own errors are written to be read by a student. */
function isWordedForPeople(error: unknown): error is Error {
    return (
        error instanceof Error &&
        [
            'StorageFullError',
            'SaveFailedError',
            'UnreadableFileError',
            'CannotMakeVideoError',
            'RecordingError',
        ].includes(error.name)
    );
}
