import {
    ApplicationRef,
    Component,
    computed,
    inject,
    linkedSignal,
    signal,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import {
    cutKindOf,
    CUTS,
    effectKindOf,
    EFFECTS,
    firstPlaces,
    newEffect,
    SIZES,
} from '../content/effects';
import type { CutId, EffectId, Place, SceneEffect } from '../model';
import { effectCount } from '../state/project';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { EffectPlacesComponent } from './parts/effect-places.component';
import { MoviePlayerComponent } from './parts/movie-player.component';
import { StageBarComponent } from './parts/stage-bar.component';

/** What is shown of the two scenes around a change. */
const LEAD = 1;
const AFTER = 0.8;
/** More than this and the idea gets lost. */
const PLENTY = 4;

@Component({
    selector: 'sol-slingshot-effects',
    imports: [
        EffectPlacesComponent,
        MoviePlayerComponent,
        RouterLink,
        StageBarComponent,
    ],
    styleUrl: 'effects.component.css',
    template: `
        <sol-stage-bar
            [project]="project()"
            [current]="4"
            [back]="['/slingshot', project().id, 'finish']"
        />
        <div class="scroll">
            <h1>Effects</h1>
            <p>
                {{
                    count() > plenty
                        ? 'You have ' +
                          count() +
                          '. Try taking one out, so your idea still stands out.'
                        : 'Two or three are enough for one minute. Save them for the parts you want people to remember.'
                }}
            </p>
            <div class="slide" role="group" aria-label="Scenes">
                @for (each of project().scenes; track $index) {
                    <button
                        type="button"
                        class="pill"
                        [attr.aria-pressed]="index() === $index"
                        (click)="open($index)"
                    >
                        {{ $index + 1 }}. {{ each.name }}
                        @if (each.effect || (each.cut && !$last)) {
                            <i><span class="unseen">, has an effect</span></i>
                        }
                    </button>
                }
            </div>
            <div class="look">
                <div class="frame">
                    <sol-movie-player
                        #player
                        [project]="shown()"
                        [scene]="around() ? undefined : index()"
                        [between]="around()"
                        [hasButton]="false"
                    />
                    @if (places().length && !around() && !player.playing()) {
                        <sol-effect-places
                            [places]="places()"
                            [names]="placeNames()"
                            (moved)="change({ points: $event })"
                            (settled)="save()"
                        />
                    }
                </div>
                <div class="about">
                    @if (around()) {
                        <b>{{ cut()?.name ?? 'Straight cut' }}</b>
                        <p>
                            {{ cut()?.about ?? 'The next scene just begins.' }}
                        </p>
                    } @else {
                        <b>{{ kind()?.name ?? 'No effect' }}</b>
                        <p>{{ kind()?.about }}</p>
                        @if (places().length) {
                            <p>
                                Drag the
                                {{ places().length > 1 ? 'circles' : 'circle' }}
                                to the right place.
                            </p>
                        }
                    }
                    <button type="button" class="pill" (click)="toggle()">
                        {{ player.playing() ? 'Stop' : 'Play' }}
                    </button>
                </div>
            </div>
            @if (scene().clip) {
                @if (kind(); as kind) {
                    @if (kind.text; as text) {
                        <div>
                            <label for="words"
                                ><b>{{ text.label }}</b></label
                            >
                            <input
                                #words
                                id="words"
                                type="text"
                                autocomplete="off"
                                [attr.maxlength]="text.longest"
                                [placeholder]="text.otherwise"
                                [value]="effect()?.text ?? ''"
                                (focus)="around.set(undefined)"
                                (input)="change({ text: words.value })"
                                (change)="save()"
                            />
                        </div>
                    }
                    @if (kind.hasSize) {
                        <div>
                            <label for="size"><b>Size</b></label>
                            <input
                                #size
                                id="size"
                                type="range"
                                step="0.1"
                                [min]="sizes.least"
                                [max]="sizes.most"
                                [value]="effect()?.size ?? 1"
                                (input)="change({ size: size.valueAsNumber })"
                                (change)="save()"
                            />
                        </div>
                    }
                }
                <section>
                    <h2 id="effect">In this scene</h2>
                    <div class="choices" role="group" aria-labelledby="effect">
                        <button
                            type="button"
                            [attr.aria-pressed]="!effect()"
                            (click)="choose(undefined)"
                        >
                            No effect
                        </button>
                        @for (each of effects; track each.id) {
                            <button
                                type="button"
                                [attr.aria-pressed]="effect()?.id === each.id"
                                (click)="choose(each.id)"
                            >
                                {{ each.name }}
                            </button>
                        }
                    </div>
                </section>
            } @else {
                <section class="panel">
                    <h2>This scene has no clip yet</h2>
                    <p>Add one, then come back and give it an effect.</p>
                    <a
                        class="pill"
                        [routerLink]="[
                            '/slingshot',
                            project().id,
                            'film',
                            index() + 1,
                        ]"
                        >Go to the scene</a
                    >
                </section>
            }
            @if (next(); as next) {
                <section>
                    <h2 id="cut">Changing to “{{ next.name }}”</h2>
                    <div class="choices" role="group" aria-labelledby="cut">
                        <button
                            type="button"
                            [attr.aria-pressed]="!scene().cut"
                            (click)="chooseCut(undefined)"
                        >
                            Straight cut
                        </button>
                        @for (each of cuts; track each.id) {
                            <button
                                type="button"
                                [attr.aria-pressed]="scene().cut === each.id"
                                (click)="chooseCut(each.id)"
                            >
                                {{ each.name }}
                            </button>
                        }
                    </div>
                </section>
            }
            <label class="check">
                <input
                    #sounds
                    type="checkbox"
                    [checked]="!project().isEffectMuted"
                    (change)="mute(!sounds.checked)"
                />
                <span>Play the sounds of effects</span>
            </label>
        </div>
        <div class="foot">
            <a class="go" [routerLink]="['/slingshot', project().id, 'finish']"
                >Done</a
            >
        </div>
    `,
})
export class EffectsComponent {
    private readonly app = inject(ApplicationRef);
    private readonly store = inject(SlingshotStore);
    private readonly player = viewChild.required(MoviePlayerComponent);

    protected readonly project = injectProject();
    protected readonly effects = EFFECTS;
    protected readonly cuts = CUTS;
    protected readonly sizes = SIZES;
    protected readonly plenty = PLENTY;

    protected readonly index = signal(0);
    /** While the change to the next scene is shown, from when to when. */
    protected readonly around = signal<[number, number] | undefined>(undefined);
    protected readonly scene = computed(
        () => this.project().scenes[this.index()] ?? this.project().scenes[0]
    );
    protected readonly next = computed(
        () => this.project().scenes[this.index() + 1]
    );
    protected readonly count = computed(() => effectCount(this.project()));

    /** Ahead of the saved one while a finger is still moving. */
    protected readonly effect = linkedSignal(() => this.scene().effect);
    protected readonly kind = computed(() => effectKindOf(this.effect()?.id));
    protected readonly cut = computed(() => cutKindOf(this.scene().cut));
    protected readonly places = computed((): Place[] => {
        const effect = this.effect();
        return effect
            ? firstPlaces(effect.id).map(
                  (place, k) => effect.points[k] ?? place
              )
            : [];
    });
    protected readonly placeNames = computed(
        () => this.kind()?.points.map(({ name }) => name) ?? []
    );
    protected readonly shown = computed(() => {
        const project = this.project();
        return {
            ...project,
            scenes: project.scenes.map((scene, k) =>
                k === this.index() ? { ...scene, effect: this.effect() } : scene
            ),
        };
    });
    private readonly start = computed(() =>
        this.project()
            .scenes.slice(0, this.index())
            .reduce((sum, { seconds }) => sum + seconds, 0)
    );

    protected open(index: number): void {
        this.around.set(undefined);
        this.index.set(index);
        this.showEffect();
    }

    protected choose(id: EffectId | undefined): void {
        this.around.set(undefined);
        this.effect.set(id && newEffect(id));
        this.save();
        if (id) this.playFrom(() => this.start());
        else this.player().stop();
    }

    protected chooseCut(id: CutId | undefined): void {
        const end = this.start() + this.scene().seconds;
        this.store.setCut(this.project().id, this.index(), id);
        this.around.set([
            end - LEAD,
            end + (cutKindOf(id)?.seconds ?? 0) + AFTER,
        ]);
        this.playFrom(() => end - LEAD);
    }

    protected change(changes: Partial<SceneEffect>): void {
        this.effect.update((effect) => effect && { ...effect, ...changes });
        this.showEffect();
    }

    protected save(): void {
        this.store.setEffect(this.project().id, this.index(), this.effect());
        void this.store.saveNow();
    }

    protected toggle(): void {
        if (this.player().playing()) this.player().stop();
        else this.playFrom(() => this.around()?.[0] ?? this.start());
    }

    protected mute(isMuted: boolean): void {
        this.store.muteEffects(this.project().id, isMuted);
    }

    /** Rests on a moment where the effect can be seen. */
    private showEffect(): void {
        if (this.around()) this.around.set(undefined);
        if (this.player().playing()) this.player().stop();
        this.app.tick();
        this.player().seek(
            this.start() +
                Math.min(this.kind()?.shownAt ?? 0, this.scene().seconds - 0.1)
        );
    }

    /** Phones only allow sound within the tap, so the player can't wait. */
    private playFrom(moment: () => number): void {
        this.player().stop();
        this.app.tick();
        this.player().play();
        this.player().seek(moment());
    }
}
