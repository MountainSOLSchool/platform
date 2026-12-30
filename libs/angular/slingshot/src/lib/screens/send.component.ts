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
            <h1>Send your video to National Geographic</h1>
            @if (daysLeft() === undefined) {
                <section class="panel">
                    <h2>The deadline has passed</h2>
                    <p>
                        Videos were due February 5, 2027. You can still share
                        yours with your class, your family or your town, and ask
                        us about next year’s challenge.
                    </p>
                </section>
            }
            <section class="panel">
                <h2>1. Ask a parent or guardian</h2>
                <p>
                    If you are under 18, you enter a parent or guardian’s email
                    when you sign up. They get an email with a button that says
                    “I Consent,” and they have to tap it before you can send
                    your video. Ask them a few days before the deadline.
                </p>
                <label class="check">
                    <input
                        #parent
                        type="checkbox"
                        [checked]="project().checks['parent']"
                        (change)="check(parent.checked)"
                    />
                    <span>My parent or guardian gave consent</span>
                </label>
            </section>
            <section class="panel">
                <h2>2. Create an account</h2>
                <p>
                    Sign up on the challenge website, which is run by Videos for
                    Change. If you are on a team, each person needs an account.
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
                <p>
                    Choose the video you saved to your phone. If the website
                    asks for a title and a description, you can copy these.
                </p>
                <p class="words">
                    <b>{{ project().title || 'Your title' }}</b
                    ><br />{{ description() }}
                </p>
                <button type="button" class="pill" (click)="copy()">
                    Copy the title and description
                </button>
            </section>
            <section class="panel">
                <h2>Need help?</h2>
                <p>
                    We are happy to meet with you, Zoom with you, or help in any
                    way that you need.
                </p>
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
                'This page can’t copy for you. Press and hold the text to copy it.'
            );
        }
    }
}
