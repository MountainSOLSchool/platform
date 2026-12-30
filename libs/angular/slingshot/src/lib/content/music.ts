export interface MusicTrack {
    id: string;
    name: string;
    /** How it feels, in a few words. */
    about: string;
    /** Under `/assets/slingshot/music/`. */
    file: string;
    duration: number;
    credit: string;
}

export const MUSIC_TRACKS: MusicTrack[] = [];
