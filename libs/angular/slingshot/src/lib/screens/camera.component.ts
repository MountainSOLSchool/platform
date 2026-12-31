import {
    Component,
    computed,
    DestroyRef,
    type ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { openCamera, record, type Recording } from '../movie';
import { Notices } from '../state/notices';
import { Recordings } from '../state/recordings';
import { injectPosition, injectProject } from '../state/route-state';
import { IconComponent } from './parts/icon.component';

/** A little more than the scene needs, so the ends can be trimmed. */
const EXTRA_SECONDS = 2;

type CameraState =
    | { status: 'opening' }
    | { status: 'ready' }
    | { status: 'filming'; time: number }
    | { status: 'saving' };

@Component({
    selector: 'sol-slingshot-camera',
    imports: [IconComponent, RouterLink],
    styleUrl: 'camera.component.css',
    template: `
        <video
            #view
            autoplay
            playsinline
            [muted]="true"
            [class.is-mirrored]="facing() === 'user'"
        ></video>
        <svg
            viewBox="0 0 180 320"
            preserveAspectRatio="xMidYMid slice"
            aria-hidden="true"
            [class.is-faint]="isFilming()"
        >
            @switch (scene().shot) {
                @case ('wide') {
                    <path d="M0 106h180M0 213h180M60 0v320M120 0v320" />
                }
                @case ('medium') {
                    <circle cx="90" cy="120" r="34" />
                    <path d="M26 320c0-90 24-142 64-142s64 52 64 142" />
                }
                @case ('close') {
                    <ellipse cx="90" cy="160" rx="66" ry="84" />
                }
                @case ('hands') {
                    <rect x="24" y="150" width="132" height="120" rx="20" />
                }
                @case ('over') {
                    <circle cx="116" cy="126" r="30" />
                    <path d="M0 320V190c44-18 76 24 76 130" />
                }
            }
        </svg>
        <div class="top">
            <div class="line spread">
                <a
                    class="round"
                    aria-label="Close camera"
                    replaceUrl
                    [routerLink]="scenePath()"
                >
                    <sol-icon name="close" />
                </a>
                <button
                    type="button"
                    class="round"
                    aria-label="Turn camera around"
                    [disabled]="state().status !== 'ready'"
                    (click)="turn()"
                >
                    <sol-icon name="turn" />
                </button>
            </div>
            <h1>{{ scene().name }}</h1>
            <p>{{ scene().hint }}</p>
            @if (scene().live && scene().say) {
                <p class="say">{{ scene().say }}</p>
            }
        </div>
        <div class="bottom">
            <span class="clock" aria-hidden="true">{{ clock() }}</span>
            <div class="bar" aria-hidden="true">
                <i [style.width.%]="progress()"></i>
            </div>
            <button
                type="button"
                class="shutter"
                [class.is-filming]="isFilming()"
                [attr.aria-label]="isFilming() ? 'Stop filming' : 'Film'"
                [disabled]="
                    state().status === 'opening' || state().status === 'saving'
                "
                (click)="press()"
            >
                <i></i>
            </button>
            <span class="unseen" role="status">{{ spoken() }}</span>
        </div>
    `,
})
export class CameraComponent {
    private readonly router = inject(Router);
    private readonly notices = inject(Notices);
    private readonly recordings = inject(Recordings);

    protected readonly project = injectProject();
    protected readonly index = injectPosition('scene');
    protected readonly scene = computed(
        () => this.project().scenes[this.index()] ?? this.project().scenes[0]
    );
    protected readonly scenePath = computed(() => [
        '/slingshot',
        this.project().id,
        'film',
        `${this.index() + 1}`,
    ]);

    protected readonly state = signal<CameraState>({ status: 'opening' });
    protected readonly facing = signal<'user' | 'environment'>(
        this.scene().shot === 'medium' && this.scene().live
            ? 'user'
            : 'environment'
    );
    protected readonly isFilming = computed(
        () => this.state().status === 'filming'
    );
    private readonly time = computed(() => {
        const state = this.state();
        return state.status === 'filming' ? state.time : 0;
    });
    private readonly secondsLeft = computed(() =>
        Math.ceil(this.scene().seconds - this.time())
    );
    protected readonly progress = computed(() =>
        Math.min(100, (this.time() / this.scene().seconds) * 100)
    );
    protected readonly clock = computed(() => {
        if (this.state().status === 'saving') return 'Saving';
        return this.secondsLeft() > 0 ? this.secondsLeft() : 'Done';
    });
    /** Every second read aloud would drown out the student. */
    protected readonly spoken = computed(() => {
        const { status } = this.state();
        if (status === 'saving') return 'Saving your clip';
        if (status !== 'filming') return '';
        const left = this.secondsLeft();
        if (left <= 0) return 'Done';
        return left <= 3
            ? '3 seconds left'
            : `Filming. ${this.scene().seconds} seconds.`;
    });

    private readonly view =
        viewChild.required<ElementRef<HTMLVideoElement>>('view');
    private stream?: MediaStream;
    private recording?: Recording;
    private isClosed = false;

    constructor() {
        void this.open();
        inject(DestroyRef).onDestroy(() => {
            this.isClosed = true;
            this.recording?.stop();
            this.close();
        });
    }

    protected turn(): void {
        this.facing.update((facing) =>
            facing === 'user' ? 'environment' : 'user'
        );
        void this.open();
    }

    protected press(): void {
        if (this.recording) this.recording.stop();
        else void this.film();
    }

    private async open(): Promise<void> {
        this.close();
        this.state.set({ status: 'opening' });
        try {
            const stream = await openCamera(this.facing());
            this.stream = stream;
            if (this.isClosed) {
                this.close();
                return;
            }
            this.view().nativeElement.srcObject = stream;
            this.state.set({ status: 'ready' });
        } catch {
            this.leave(
                'This page can’t use your camera. Film with your phone’s camera app, then tap “Choose from my phone”.'
            );
        }
    }

    private async film(): Promise<void> {
        if (!this.stream) return;
        const project = this.project();
        const index = this.index();
        this.state.set({ status: 'filming', time: 0 });
        try {
            const recording = record(this.stream, {
                kind: 'video',
                maxSeconds: this.scene().seconds + EXTRA_SECONDS,
                onTime: (time) => this.state.set({ status: 'filming', time }),
            });
            this.recording = recording;
            const file = await recording.done;
            // Leaving while filming means they didn't want it.
            if (this.isClosed) return;
            this.state.set({ status: 'saving' });
            this.close();
            if (
                await this.recordings.keepClip(
                    project,
                    index,
                    file,
                    recording.wasInterrupted
                )
            ) {
                this.leave();
                return;
            }
        } catch (error) {
            this.notices.showError(
                error,
                'That recording didn’t work. Please try again.'
            );
        }
        this.recording = undefined;
        if (!this.isClosed) await this.open();
    }

    private leave(why?: string): void {
        if (this.isClosed) return;
        if (why) this.notices.show(why);
        // So Back doesn't turn the camera on again.
        void this.router.navigate(this.scenePath(), { replaceUrl: true });
    }

    private close(): void {
        this.stream?.getTracks().forEach((track) => track.stop());
        this.stream = undefined;
    }
}
