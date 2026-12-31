import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    input,
    linkedSignal,
    output,
    resource,
    signal,
} from '@angular/core';
import { findSongs, loadSongs, MOODS, type Song } from '../../content/music';
import type { Music } from '../../model';
import { keepSong, loadSample, playSample, SongError } from '../../movie';
import { Notices } from '../../state/notices';
import { IconComponent } from './icon.component';

const ROWS = 12;
const NOT_REACHED =
    'That song couldn’t be reached. Check your connection, then try again. Some schools block the Internet Archive. Music from your own phone always works.';

/** Finds a song by its name, its mood or what is played in it. */
@Component({
    selector: 'sol-song-finder',
    imports: [IconComponent],
    styleUrl: 'song-finder.component.css',
    template: `
        <div>
            <label for="song"><b>Search songs</b></label>
            <input
                #search
                id="song"
                type="text"
                enterkeyhint="search"
                autocomplete="off"
                placeholder="Guitar, calm, river"
                [value]="words()"
                (input)="words.set(search.value)"
                (keydown.enter)="search.blur()"
            />
        </div>
        <div class="slide" role="group" aria-label="Moods">
            @for (name of moods; track name) {
                <button
                    type="button"
                    class="pill"
                    [attr.aria-pressed]="mood() === name"
                    (click)="mood.set(mood() === name ? '' : name)"
                >
                    {{ name }}
                </button>
            }
        </div>
        @if (songs.status() === 'error') {
            <div class="panel">
                <p>The list of songs couldn’t be opened.</p>
                <button type="button" class="pill" (click)="songs.reload()">
                    Try again
                </button>
            </div>
        } @else if (songs.hasValue()) {
            <p class="count" role="status">
                @if (found().length) {
                    {{ found().length }}
                    {{ found().length === 1 ? 'song' : 'songs' }}
                } @else {
                    No songs match. Try one word, such as “piano”, or another
                    mood.
                }
            </p>
            <ul>
                @for (song of shown(); track song.id) {
                    <li [class.is-chosen]="song.id === chosen()">
                        <button
                            type="button"
                            class="listen"
                            [attr.aria-label]="
                                (sample()?.id === song.id ? 'Stop' : 'Play') +
                                ' ' +
                                song.name
                            "
                            (click)="listen(song)"
                        >
                            <span
                                class="round"
                                [class.is-loading]="
                                    sample()?.id === song.id &&
                                    !sample()?.isPlaying
                                "
                                ><sol-icon
                                    [name]="
                                        sample()?.id === song.id
                                            ? 'stop'
                                            : 'play'
                                    "
                            /></span>
                            <span>
                                <b>{{ song.name }}</b>
                                <small>{{ about(song) }}</small>
                            </span>
                        </button>
                        @if (song.id === chosen()) {
                            <span class="mark"
                                ><sol-icon name="check" /> Chosen</span
                            >
                        } @else {
                            <button
                                type="button"
                                class="pill"
                                [attr.aria-label]="'Use ' + song.name"
                                [disabled]="adding() === song.id"
                                (click)="use(song)"
                            >
                                {{ adding() === song.id ? 'Adding…' : 'Use' }}
                            </button>
                        }
                    </li>
                }
            </ul>
            @if (found().length > shown().length) {
                <button
                    type="button"
                    class="alt"
                    (click)="rows.set(rows() + 2 * step)"
                >
                    Show more songs
                </button>
            }
            <small
                >Songs by {{ songs.value()[0]?.artist }}, from the Internet
                Archive. His name is shown at the end of your video.</small
            >
        } @else {
            <p class="count">Opening the list…</p>
        }
    `,
})
export class SongFinderComponent {
    private readonly notices = inject(Notices);

    /** The id of the song in the video now. */
    readonly chosen = input<string>();
    readonly picked = output<Music>();
    /** So that a playing video can stop. */
    readonly listening = output();

    protected readonly moods = MOODS;
    protected readonly step = ROWS;
    protected readonly songs = resource({ loader: () => loadSongs() });
    protected readonly words = signal('');
    protected readonly mood = signal('');
    protected readonly found = computed(() =>
        findSongs(
            this.songs.hasValue() ? this.songs.value() : [],
            this.words(),
            this.mood()
        )
    );
    protected readonly rows = linkedSignal({
        source: this.found,
        computation: () => ROWS,
    });
    protected readonly shown = computed(() =>
        this.found().slice(0, this.rows())
    );
    protected readonly sample = signal<
        { id: string; isPlaying: boolean } | undefined
    >(undefined);
    protected readonly adding = signal('');

    private endSample?: () => void;
    private download?: AbortController;

    constructor() {
        // It opens below the edge of the screen.
        const element: HTMLElement = inject(ElementRef).nativeElement;
        afterNextRender(() => element.scrollIntoView?.({ block: 'start' }));
        inject(DestroyRef).onDestroy(() => {
            this.stop();
            this.download?.abort();
        });
    }

    stop(): void {
        this.endSample?.();
    }

    protected about({ moods, instruments }: Song): string {
        return [...moods.slice(0, 2), ...instruments.slice(0, 2)].join(', ');
    }

    protected listen(song: Song): void {
        const wasThis = this.sample()?.id === song.id;
        this.stop();
        if (wasThis) return;
        this.notices.hide();
        this.listening.emit();
        this.sample.set({ id: song.id, isPlaying: false });
        this.endSample = playSample(loadSample(song), (state, problem) => {
            if (state === 'playing') {
                this.sample.set({ id: song.id, isPlaying: true });
                return;
            }
            this.sample.set(undefined);
            if (problem) this.explain(problem);
        });
    }

    protected async use(song: Song): Promise<void> {
        this.download?.abort();
        const download = new AbortController();
        this.download = download;
        this.adding.set(song.id);
        try {
            const music = await keepSong(song, download.signal);
            this.stop();
            this.picked.emit(music);
        } catch (error) {
            if (!download.signal.aborted) this.explain(error);
        } finally {
            if (this.download === download) this.adding.set('');
        }
    }

    private explain(error: unknown): void {
        if (error instanceof SongError && error.isGone) {
            this.notices.show(
                'That song isn’t there anymore. Please choose another one.'
            );
        } else {
            this.notices.showError(error, NOT_REACHED);
        }
    }
}
