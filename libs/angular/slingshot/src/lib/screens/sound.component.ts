import {
    Component,
    computed,
    ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { EVEN_LEVELS, type LevelKind, type Music } from '../model';
import { keepMusicFile, MUSIC_PLACE, soundKinds } from '../movie';
import { Notices } from '../state/notices';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { injectFocus } from './parts/focus';
import { MoviePlayerComponent } from './parts/movie-player.component';
import { SongFinderComponent } from './parts/song-finder.component';
import { StageBarComponent } from './parts/stage-bar.component';

const SLIDERS: { kind: LevelKind; name: string; whenNone: string }[] = [
    {
        kind: 'voice',
        name: 'Your voice',
        whenNone:
            'No one is talking yet. Record your voice in the Voice stage.',
    },
    {
        kind: 'clip',
        name: 'Sound from your clips',
        whenNone: 'No background sound from your clips is used.',
    },
    {
        kind: 'music',
        name: 'Music',
        whenNone: 'Choose some music first.',
    },
];

@Component({
    selector: 'sol-slingshot-sound',
    imports: [MoviePlayerComponent, SongFinderComponent, StageBarComponent],
    styleUrl: 'sound.component.css',
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="4"
            [back]="['/slingshot', project().id, 'finish']"
        />
        <div class="scroll">
            <h1 tabindex="-1">Music and sound</h1>
            <sol-movie-player
                [project]="project()"
                (started)="finder()?.stop()"
                (missingSound)="missingSound.set($event)"
            />
            <section aria-labelledby="music-heading">
                <h2 id="music-heading">Music</h2>
                @if (project().music; as music) {
                    <div class="panel line spread">
                        <p>
                            <b>{{ music.name }}</b>
                            <small>{{
                                music.artist
                                    ? 'by ' + music.artist
                                    : 'From your phone'
                            }}</small>
                        </p>
                        <button type="button" class="pill" (click)="remove()">
                            Remove
                        </button>
                    </div>
                    @if (isMissing()) {
                        <p role="alert">
                            <b
                                >This music couldn’t be opened. Please choose it
                                again.</b
                            >
                        </p>
                    }
                } @else {
                    <p class="panel">No music</p>
                }
                <div class="ways">
                    <button
                        type="button"
                        class="go"
                        [attr.aria-expanded]="isFinding()"
                        (click)="isFinding.set(!isFinding())"
                    >
                        {{
                            isFinding()
                                ? 'Close the songs'
                                : project().music
                                  ? 'Find another song'
                                  : 'Find a song'
                        }}
                    </button>
                    <label class="pill" [class.is-busy]="isOpening()">
                        {{
                            isOpening()
                                ? 'Opening your music…'
                                : 'Choose music from my phone'
                        }}
                        <input
                            #file
                            class="unseen"
                            type="file"
                            accept="audio/*,.mp3,.m4a,.aac,.wav"
                            [disabled]="isOpening()"
                            (change)="open(file)"
                        />
                    </label>
                    <small
                        >Music from your phone has to be music you made or have
                        permission to use.</small
                    >
                </div>
                @if (isFinding()) {
                    <sol-song-finder
                        [chosen]="project().music?.trackId"
                        (listening)="player().stop()"
                        (picked)="choose($event)"
                    />
                }
            </section>
            <section aria-labelledby="volume-heading">
                <h2 id="volume-heading">Volume</h2>
                <p>
                    Voices are about equally loud, and the rest gets quieter
                    while someone talks. Move a slider to change that.
                </p>
                @for (slider of sliders(); track slider.kind) {
                    <div class="level">
                        <label [for]="'level-' + slider.kind"
                            ><b>{{ slider.name }}</b></label
                        >
                        @if (slider.isUsed) {
                            <span aria-hidden="true">{{ slider.words }}</span>
                            <input
                                #range
                                type="range"
                                min="0"
                                max="2"
                                step="0.1"
                                [id]="'level-' + slider.kind"
                                [value]="slider.level"
                                [attr.aria-valuetext]="slider.words"
                                (input)="set(slider.kind, range.valueAsNumber)"
                            />
                            <button
                                type="button"
                                class="reset"
                                [disabled]="slider.level === 1"
                                [attr.aria-label]="
                                    'Set ' + slider.name + ' to automatic'
                                "
                                (click)="set(slider.kind, 1); range.focus()"
                            >
                                Back to automatic
                            </button>
                        } @else {
                            <small>{{ slider.whenNone }}</small>
                        }
                    </div>
                }
            </section>
        </div>
    `,
})
export class SoundComponent {
    private readonly element: HTMLElement = inject(ElementRef).nativeElement;
    private readonly focus = injectFocus();
    private readonly notices = inject(Notices);
    private readonly store = inject(SlingshotStore);
    protected readonly player = viewChild.required(MoviePlayerComponent);
    protected readonly finder = viewChild(SongFinderComponent);

    protected readonly project = injectProject();
    protected readonly isFinding = signal(false);
    protected readonly isOpening = signal(false);
    protected readonly missingSound = signal<string[]>([]);
    protected readonly isMissing = computed(() =>
        this.missingSound().includes(MUSIC_PLACE)
    );
    protected readonly sliders = computed(() => {
        const used = soundKinds(this.project());
        const levels = this.project().levels ?? EVEN_LEVELS;
        return SLIDERS.map((slider) => ({
            ...slider,
            isUsed: used[slider.kind],
            level: levels[slider.kind],
            words: inWords(levels[slider.kind]),
        }));
    });

    protected set(kind: LevelKind, level: number): void {
        this.store.setLevel(this.project().id, kind, level);
    }

    protected choose(music: Music): void {
        this.store.setMusic(this.project().id, music);
        this.isFinding.set(false);
        this.notices.show(`“${music.name}” is in your video now.`);
        this.element.querySelector('.scroll')?.scrollTo(0, 0);
        this.focus('h1');
    }

    protected remove(): void {
        this.store.setMusic(this.project().id, undefined);
        this.focus('.ways .go');
    }

    protected async open(input: HTMLInputElement): Promise<void> {
        const file = input.files?.[0];
        // So that picking the same file again counts as a change.
        input.value = '';
        if (!file) return;
        this.finder()?.stop();
        this.isOpening.set(true);
        try {
            this.choose(await keepMusicFile(file));
        } catch (error) {
            this.notices.showError(
                error,
                'That music couldn’t be opened. Try another file, such as an MP3 or M4A.'
            );
        } finally {
            this.isOpening.set(false);
        }
    }
}

function inWords(level: number): string {
    if (!level) return 'Off';
    if (level === 1) return 'Automatic';
    const change = Math.round(Math.abs(level - 1) * 10);
    return `${level < 1 ? 'Quieter' : 'Louder'}, ${change} of 10`;
}
