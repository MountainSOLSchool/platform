import {
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    signal,
} from '@angular/core';
import { DOWNLOAD_MB, isDownloaded } from '../../listen/files';
import { type Fit, fitOf, Listener } from '../../listen/listener';
import type { Project } from '../../model';

const RESULTS: Record<Fit, string> = {
    matched: 'Matched',
    changed: 'Changed since it was matched',
    unmatched: 'Couldn’t match, spread evenly',
    new: 'Not matched yet',
};

/** Offers to match the captions to the moments the words are said. */
@Component({
    selector: 'sol-line-up',
    providers: [Listener],
    template: `
        @if (scenes().length) {
            <section class="panel" aria-labelledby="line-up">
                <h2 id="line-up">Match captions to your voice</h2>
                <p>
                    Listens to your recordings and shows each caption when you
                    say it. Your voice stays on your phone.
                </p>
                @if (work()) {
                    <p class="line spread">
                        <b id="line-up-step">{{ step() }}</b>
                        <span aria-hidden="true">{{ percent() }}%</span>
                    </p>
                    <progress
                        aria-labelledby="line-up-step"
                        max="100"
                        [value]="percent()"
                    ></progress>
                }
                @if (work() || !isAllMatched()) {
                    <!-- One button, so the keyboard stays on it. -->
                    <button
                        type="button"
                        [class]="work() ? 'alt' : 'pill'"
                        (click)="work() ? stop() : start()"
                    >
                        {{ label() }}
                    </button>
                }
                @if (!isHere() && !work() && !isAllMatched()) {
                    <small
                        >Downloads {{ size }} MB once, so Wi-Fi is best.</small
                    >
                }
                @if (problem()) {
                    <p>{{ problem() }}</p>
                }
                @if (isAllMatched()) {
                    <p><b>Every caption follows your voice.</b></p>
                } @else if (isMixed()) {
                    <p>
                        {{ matchedCount() }} of {{ scenes().length }} scenes
                        follow your voice.
                    </p>
                    <ul>
                        @for (scene of unmatched(); track scene.index) {
                            <li>
                                <b>{{ scene.name }}</b
                                >&ngsp;
                                <span>{{ scene.result }}</span>
                            </li>
                        }
                    </ul>
                }
                @if (hasMisses()) {
                    <p>
                        To match a scene, its script needs the same words as the
                        recording.
                    </p>
                }
                <small>
                    <a href="/assets/listen/NOTICE.txt" target="_blank"
                        >Speech model by NVIDIA, CC BY 4.0</a
                    >
                </small>
            </section>
            <p class="unseen" role="status">{{ said() }}</p>
        }
    `,
    styles: `
        .pill {
            justify-content: center;
            min-height: 52px;
            background: var(--blue);
            color: #fff;
            font-size: 18px;
        }
        progress {
            width: 100%;
            height: 12px;
            overflow: hidden;
            border: 0;
            border-radius: 6px;
            background: var(--panel-2);
            appearance: none;
        }
        progress::-webkit-progress-bar {
            background: var(--panel-2);
        }
        progress::-webkit-progress-value {
            background: var(--blue);
        }
        progress::-moz-progress-bar {
            background: var(--blue);
        }
        ul {
            margin: 0;
            padding: 0;
            list-style: none;
        }
        li {
            display: flex;
            flex-wrap: wrap;
            justify-content: space-between;
            gap: 0 12px;
            padding: 8px 0;
            border-top: 2px solid var(--panel-2);
        }
        li b {
            overflow-wrap: anywhere;
        }
    `,
})
export class LineUpComponent {
    private readonly listener = inject(Listener);

    readonly project = input.required<Project>();

    protected readonly size = DOWNLOAD_MB;
    protected readonly work = this.listener.work;
    protected readonly problem = this.listener.problem;
    protected readonly isHere = signal(true);
    private readonly hasRun = signal(false);

    protected readonly scenes = computed(() =>
        this.project().scenes.flatMap((scene, index) => {
            const fit = fitOf(scene, this.listener.unmatched());
            return fit
                ? [{ index, name: scene.name, fit, result: RESULTS[fit] }]
                : [];
        })
    );
    protected readonly unmatched = computed(() =>
        this.scenes().filter(({ fit }) => fit !== 'matched')
    );
    protected readonly matchedCount = computed(
        () => this.scenes().length - this.unmatched().length
    );
    protected readonly isAllMatched = computed(() => !this.unmatched().length);
    /** Whether it says anything to list the scenes. */
    protected readonly isMixed = computed(() =>
        this.scenes().some(({ fit }) => fit !== 'new')
    );
    protected readonly hasMisses = computed(() =>
        this.scenes().some(({ fit }) => fit === 'unmatched')
    );
    protected readonly label = computed(() => {
        if (this.work()) return 'Cancel';
        const isTried = this.unmatched().every(
            ({ fit }) => fit === 'unmatched'
        );
        return isTried ? 'Try again' : 'Match captions';
    });
    protected readonly step = computed(() =>
        this.work()?.step === 'download'
            ? 'Downloading'
            : 'Listening to your voice'
    );
    protected readonly percent = computed(() =>
        Math.floor((this.work()?.done ?? 0) * 100)
    );

    /** For screen readers. */
    protected readonly said = computed(() => {
        if (this.work()) return this.step();
        if (!this.hasRun() || this.problem()) return this.problem();
        return `${this.matchedCount()} of ${this.scenes().length} scenes follow your voice`;
    });

    constructor() {
        inject(DestroyRef).onDestroy(() => this.listener.stop());
        void this.look();
    }

    protected async start(): Promise<void> {
        this.hasRun.set(true);
        await this.listener.run(this.project());
        await this.look();
    }

    protected stop(): void {
        this.listener.stop();
    }

    private async look(): Promise<void> {
        this.isHere.set(await isDownloaded());
    }
}
