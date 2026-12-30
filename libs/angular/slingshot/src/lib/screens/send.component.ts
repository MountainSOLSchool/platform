import { Component, computed, inject } from '@angular/core';
import { Notices } from '../state/notices';
import { injectProject } from '../state/route-state';
import { SlingshotStore } from '../state/slingshot-store';
import { IconComponent } from './parts/icon.component';
import { RouterLink } from '@angular/router';

@Component({
    selector: 'sol-slingshot-send',
    imports: [IconComponent, RouterLink],
    template: `
        <div class="top">
            <a class="round" aria-label="Back" [routerLink]="back()">
                <sol-icon name="back" />
            </a>
        </div>
        <div class="scroll">
            <h1>Send it to National Geographic</h1>
            @if (daysLeft() === undefined) {
                <section class="panel">
                    <h2>This year’s deadline has passed</h2>
                    <p>
                        Videos were due February 5. You can still show yours to
                        your class, your family or your town, and ask Mountain
                        SOL about next year.
                    </p>
                </section>
            }
            <section class="panel">
                <h2>1. Get a parent’s yes</h2>
                <p>
                    If you’re under 18, National Geographic emails your parent
                    or guardian a link. They must tap “I Consent” before you can
                    send your video. Do this now, not on the last day.
                </p>
                <label class="check">
                    <input
                        #parent
                        type="checkbox"
                        [checked]="project().checks['parent']"
                        (change)="check(parent.checked)"
                    />
                    <span>My parent or guardian said yes</span>
                </label>
            </section>
            <section class="panel">
                <h2>2. Make your account</h2>
                <p>
                    You sign up on their site. If you’re a team, each person
                    joins, up to six.
                </p>
                <p>
                    <a
                        href="https://slingshot.videosforchange.org/signup"
                        target="_blank"
                        rel="noopener"
                        >slingshot.videosforchange.org</a
                    >
                </p>
            </section>
            <section class="panel">
                <h2>3. Upload your video</h2>
                <p>Copy these words, then choose the video you saved.</p>
                <p class="words">
                    <b>{{ project().title || 'Your title' }}</b
                    ><br />{{ description() }}
                </p>
                <button type="button" class="pill" (click)="copy()">
                    Copy the words
                </button>
            </section>
            <section class="panel">
                <h2>Stuck?</h2>
                <p>Mountain SOL can help you in person or on a call.</p>
                <p>
                    <a href="mailto:slingshotchallenge@mountainsol.org"
                        >slingshotchallenge&#64;mountainsol.org</a
                    >
                </p>
            </section>
        </div>
    `,
    styles: `
        .top {
            padding: 14px 16px 6px;
        }
        h1 {
            --size: clamp(38px, 11.8vw, 46px);
        }
        h2 {
            --size: 24px;
        }
        .words {
            overflow-wrap: anywhere;
        }
        .panel a {
            display: inline-grid;
            align-items: center;
            min-height: 44px;
        }
        .pill {
            justify-self: start;
        }
    `,
})
export class SendComponent {
    private readonly store = inject(SlingshotStore);
    private readonly notices = inject(Notices);

    protected readonly project = injectProject();
    protected readonly daysLeft = this.store.daysLeft;
    protected readonly back = computed(() => ['/slingshot', this.project().id]);
    protected readonly description = computed(() => {
        const { problem, fix } = this.project().answers;
        return [problem, fix].filter(Boolean).join(' ');
    });

    protected check(isChecked: boolean): void {
        this.store.check(this.project().id, 'parent', isChecked);
    }

    protected async copy(): Promise<void> {
        const { title } = this.project();
        const words = [title, this.description()].filter(Boolean).join('\n');
        try {
            await navigator.clipboard.writeText(words);
            this.notices.show('Copied.');
        } catch {
            this.notices.show(
                'Copying is off here. Press and hold the words instead.'
            );
        }
    }
}
