import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { WINNERS } from '../content/ideas';
import type { Project } from '../model';
import { canMakeVideo, isStorageLasting } from '../movie';
import { ClipPictures } from '../state/clip-pictures';
import { InstallHint } from '../state/install-hint';
import { Notices } from '../state/notices';
import { nextStage } from '../state/project';
import { SlingshotStore } from '../state/slingshot-store';
import { injectFocus } from './parts/focus';
import { IconComponent } from './parts/icon.component';
import { LearningVideoComponent } from './parts/learning-video.component';
import { cssUrl } from './parts/minute-bar.component';

const STEPS = [
    {
        name: 'Choose a topic',
        about: 'Read about 40 environmental problems, like muddy creeks or school food waste, or bring your own.',
    },
    {
        name: 'Plan what you’ll say',
        about: 'Four questions help you work out the problem, why it matters and your idea. Your answers become the script.',
    },
    {
        name: 'Film short scenes',
        about: 'Choose a layout with four or five scenes. Each scene has a suggested shot, a length and a timer.',
    },
    {
        name: 'Record your voice',
        about: 'Read your script out loud, one scene at a time, and redo any part you like.',
    },
    {
        name: 'Save your video and send it in',
        about: 'Join your scenes, turn captions on or off, and save the video to your phone. Then upload it on the challenge website.',
    },
];

@Component({
    selector: 'sol-slingshot-home',
    imports: [IconComponent, LearningVideoComponent, RouterLink],
    styleUrl: 'home.component.css',
    template: `
        <div class="scroll">
            <section class="hero on-blue">
                <a class="brand" href="https://www.mountainsol.org/slingshot/">
                    <img alt="" src="/assets/slingshot/logo.png" />
                    Mountain SOL
                </a>
                <h1>
                    Make a video for the National Geographic Slingshot Challenge
                </h1>
                <p>
                    National Geographic asks 13–18-year-olds to send in a
                    1-minute video about an environmental problem in their
                    community and their idea for solving it. Some of the videos
                    are chosen to receive up to $10,000.
                </p>
                <button type="button" class="go" (click)="start()">
                    Start my video
                </button>
                <a class="go second" routerLink="topics">Check out topics</a>
                <div class="fan" aria-hidden="true">
                    <div class="log"></div>
                    <div class="mud"></div>
                    <div class="creek"></div>
                </div>
            </section>
            <p>
                Use this page to plan, film and finish your video on your phone.
                The topic, the words and the filming are yours. Mountain SOL
                made the tools here to help you put it all together in one
                minute.
            </p>

            @if (!canFinish) {
                <section class="panel">
                    <h2 class="small">This browser can’t finish a video</h2>
                    <p>
                        You can choose a topic and plan here. Before you film,
                        update your phone or open this page on a newer one.
                    </p>
                </section>
            }
            @if (isPrivate()) {
                <section class="panel">
                    <h2 class="small">Your work won’t be saved here</h2>
                    <p>
                        This looks like a private tab, so your work will be lost
                        when you close it. Open this page in a regular tab
                        before you start.
                    </p>
                </section>
            }
            <p class="due">
                @switch (store.daysLeft()) {
                    @case (undefined) {
                        The deadline for this year’s challenge was February 5,
                        2027. You can still make a video and share it with your
                        community.
                    }
                    @case (0) {
                        <b>Videos are due today, February 5.</b>
                    }
                    @case (1) {
                        <b>Videos are due tomorrow, February 5.</b>
                    }
                    @default {
                        <b>Videos are due Friday, February 5, 2027.</b> That is
                        {{ store.daysLeft() }} days from today.
                    }
                }
            </p>

            @if (install.way() !== 'none') {
                <section class="panel">
                    <div class="line spread">
                        <h2 class="small">Use this without internet</h2>
                        <button
                            type="button"
                            class="round"
                            aria-label="Hide this"
                            (click)="install.dismiss()"
                        >
                            <sol-icon name="close" />
                        </button>
                    </div>
                    @if (install.way() === 'iphone') {
                        <p>
                            You can add this page to your Home Screen, and it
                            will open even when you have no signal, like out on
                            a trail. Tap <b>Share</b>, then
                            <b>Add to Home Screen</b>.
                        </p>
                        <p>
                            Do this before you start your video. A video you
                            start in the browser won’t appear in the Home Screen
                            version, and an iPhone can erase it if you don’t
                            open this page for a week.
                        </p>
                    } @else {
                        <p>
                            You can add this page to your phone like an app, and
                            it will open even when you have no signal, like out
                            on a trail. Your work is also less likely to be
                            erased if your phone runs low on space.
                        </p>
                        <button
                            type="button"
                            class="pill"
                            (click)="install.install()"
                        >
                            <sol-icon name="phone" /> Add to my phone
                        </button>
                    }
                </section>
            }
            @if (videos().length) {
                <h2 class="videos">Your videos</h2>
                @for (video of videos(); track video.id) {
                    @if (deleting() === video.id) {
                        <section class="panel">
                            <h3>Delete “{{ video.title }}”?</h3>
                            <p>
                                This also deletes the scenes you filmed and the
                                voice you recorded for it. You can’t undo this.
                            </p>
                            <div class="line">
                                <button
                                    type="button"
                                    class="pill keep"
                                    (click)="keep()"
                                >
                                    Keep it
                                </button>
                                <button
                                    type="button"
                                    class="pill delete"
                                    (click)="delete(video.id)"
                                >
                                    Delete it
                                </button>
                            </div>
                        </section>
                    } @else {
                        <div class="video">
                            <a [routerLink]="[video.id]">
                                <i [style.background-image]="video.picture"></i>
                                <span>
                                    <b>{{ video.title }}</b>
                                    <small>{{ video.status }}</small>
                                </span>
                            </a>
                            <button
                                type="button"
                                class="trash"
                                [attr.aria-label]="'Delete ' + video.title"
                                (click)="ask(video.id)"
                            >
                                <sol-icon name="trash" />
                            </button>
                        </div>
                    }
                }
            }

            <h2>How it works</h2>
            <ol class="steps">
                @for (step of steps; track step.name) {
                    <li>
                        <b>{{ step.name }}</b>
                        <span>{{ step.about }}</span>
                    </li>
                }
            </ol>

            <h2>Videos that won</h2>
            <p>
                These were made by other students, and each is about a minute
                long. Watch one or two to see what you’ll be making.
            </p>
            <div class="slide winners">
                @for (winner of winners; track winner.youtubeId) {
                    <sol-learning-video [video]="winner" />
                }
            </div>

            <h2>Who can enter</h2>
            <ul class="facts">
                <li>You must be 13 to 18 years old on the day you send it.</li>
                <li>You can work alone or in a team of up to six.</li>
                <li>
                    If you are under 18, a parent or guardian has to give
                    permission.
                </li>
            </ul>
            <p>
                <a
                    class="link"
                    href="https://www.nationalgeographic.org/society/projects/slingshot/"
                    target="_blank"
                    rel="noopener"
                    >Read about the challenge on National Geographic’s
                    website</a
                >
            </p>
            @if (example(); as example) {
                <h2>See an example</h2>
                <a class="example on-blue" routerLink="example">
                    <i [style.background-image]="example.picture"></i>
                    <span>
                        <b>{{ example.title }}</b>
                        This video is partly finished, so you can see how each
                        step works. Change anything you like. It goes back to
                        the way it was the next time you visit.
                    </span>
                </a>
            }

            <section class="panel">
                <h2 class="small">Started on another phone?</h2>
                <p>Open the draft file you sent from that phone.</p>
                <button
                    type="button"
                    class="pill"
                    [disabled]="isOpening()"
                    (click)="file.click()"
                >
                    {{
                        isOpening()
                            ? 'Opening your draft…'
                            : 'Open a saved draft'
                    }}
                </button>
                <input
                    #file
                    hidden
                    type="file"
                    accept=".zip,application/zip"
                    aria-label="A draft file from another phone"
                    (change)="open(file)"
                />
            </section>

            <section class="panel">
                <h2 class="small">Do you teach or lead a group?</h2>
                <p>
                    Tell us about your class, school or youth group, and we will
                    contact you to help your students take part.
                </p>
                <a class="pill" routerLink="group"
                    >Register your class or group</a
                >
            </section>

            <section class="panel">
                <h2 class="small">Need help?</h2>
                <p>
                    We are happy to meet with you, Zoom with you, or help in any
                    way that you need. Contact us at
                    <a href="mailto:slingshotchallenge@mountainsol.org"
                        >slingshotchallenge&#64;mountainsol.org</a
                    >.
                </p>
            </section>
        </div>
    `,
})
export class HomeComponent {
    private readonly router = inject(Router);
    private readonly focus = injectFocus();
    private readonly pictures = inject(ClipPictures);
    private readonly notices = inject(Notices);
    protected readonly store = inject(SlingshotStore);
    protected readonly install = inject(InstallHint);

    protected readonly winners = WINNERS;
    protected readonly steps = STEPS;
    protected readonly canFinish = canMakeVideo();
    protected readonly isPrivate = signal(false);
    /** The project whose row is asking for a yes. */
    protected readonly deleting = signal('');
    protected readonly videos = computed(() =>
        this.store.projects().map((project) => ({
            id: project.id,
            title: project.title || 'My video',
            status: statusOf(project),
            picture: cssUrl(
                this.pictures.of(project.scenes.find((s) => s.clip)?.clip)
            ),
        }))
    );

    protected readonly example = computed(() => {
        const example = this.store.example();
        const clip = example?.scenes.find((scene) => scene.clip)?.clip;
        return (
            example && {
                title: example.title,
                picture: cssUrl(this.pictures.of(clip)),
            }
        );
    });
    protected readonly isOpening = signal(false);

    constructor() {
        void isStorageLasting().then((isLasting) =>
            this.isPrivate.set(!isLasting)
        );
    }

    protected async start(): Promise<void> {
        // Loading comes after the first paint, and must not undo a new video.
        await this.store.ready;
        const { id } = this.store.start();
        await this.router.navigate(['/slingshot', id, 'ideas']);
    }

    protected async open(input: HTMLInputElement): Promise<void> {
        const file = input.files?.[0];
        input.value = '';
        if (!file) return;
        this.isOpening.set(true);
        try {
            const { id } = await this.store.open(file);
            await this.router.navigate(['/slingshot', id]);
        } catch (error) {
            this.notices.showError(
                error,
                'That draft couldn’t be opened. Please try again.'
            );
        } finally {
            this.isOpening.set(false);
        }
    }

    protected ask(id: string): void {
        this.deleting.set(id);
        this.focus('.keep');
    }

    protected keep(): void {
        this.deleting.set('');
        this.focus('.videos');
    }

    protected delete(id: string): void {
        this.keep();
        this.store.remove(id);
    }
}

const NEXT = [
    'choose a topic',
    'plan what you’ll say',
    'film your scenes',
    'record your voice',
    'finish your video',
];

function statusOf(project: Project): string {
    return project.isMade
        ? 'Finished'
        : `Next step: ${NEXT[nextStage(project)]}`;
}
