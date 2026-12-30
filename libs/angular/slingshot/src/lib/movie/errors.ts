export class StorageFullError extends Error {
    constructor() {
        super('This phone is full, so that was not saved.');
        this.name = 'StorageFullError';
    }
}

/** Saving failed for another reason than a full phone. */
export class SaveFailedError extends Error {
    constructor() {
        super('That was not saved. Keep this page open and try again.');
        this.name = 'SaveFailedError';
    }
}

export class UnreadableFileError extends Error {
    constructor() {
        super('That file could not be opened. Try another one.');
        this.name = 'UnreadableFileError';
    }
}

export class CannotMakeVideoError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CannotMakeVideoError';
    }
}

/** The camera or microphone gave nothing we can keep. */
export class RecordingError extends Error {
    constructor() {
        super('That recording did not work. Try again.');
        this.name = 'RecordingError';
    }
}
