import {
    Component,
    computed,
    DOCUMENT,
    type ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { FIRE_FUNCTIONS } from '@sol/angular/firebase/adapter';
import type {
    RegisterSlingshotGroupResponse,
    SlingshotGroup,
} from '@sol/ts/firebase/api-types';
import { Notices } from '../state/notices';
import { injectFocus } from './parts/focus';
import { IconComponent } from './parts/icon.component';

const FORM =
    'https://docs.google.com/forms/d/e/1FAIpQLScprNI1fR1v13m_s9GoH4DVTFviBf2ZW8vU6_HlRg5goUFjXg/viewform';
const VIDEOS = ['1 to 4', '5 or more', 'Not sure yet'];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface Field {
    key: 'name' | 'email' | 'phone' | 'organization' | 'address';
    label: string;
    hint?: string;
    type: 'text' | 'email' | 'tel';
    autocomplete: string;
    problem: string;
}

const FIELDS: Field[] = [
    {
        key: 'name',
        label: 'Your first and last name',
        type: 'text',
        autocomplete: 'name',
        problem: 'Enter your first and last name',
    },
    {
        key: 'email',
        label: 'Email address',
        type: 'email',
        autocomplete: 'email',
        problem: 'Enter an email address, like name@example.com',
    },
    {
        key: 'phone',
        label: 'Phone number',
        hint: 'One we can reach you at, not a school’s main number',
        type: 'tel',
        autocomplete: 'tel',
        problem: 'Enter a phone number',
    },
    {
        key: 'organization',
        label: 'School, organization or group',
        type: 'text',
        autocomplete: 'organization',
        problem: 'Enter the name of your school, organization or group',
    },
    {
        key: 'address',
        label: 'Its address',
        type: 'text',
        autocomplete: 'street-address',
        problem: 'Enter the address of your school, organization or group',
    },
];

type State = 'writing' | 'sending' | 'failed' | 'sent' | 'tested';

/** For adults. Students never register with the school, so nothing asks them to. */
@Component({
    selector: 'sol-slingshot-group',
    imports: [IconComponent, RouterLink],
    template: `
        <div class="top on-blue">
            <a class="round" routerLink="/slingshot" aria-label="Back">
                <sol-icon name="back" />
            </a>
            For teachers and group leaders
        </div>
        @if (isDone()) {
            <div class="scroll">
                <h1 tabindex="-1">
                    {{
                        state() === 'sent'
                            ? 'Your group is registered'
                            : 'This is the test site'
                    }}
                </h1>
                <p>
                    @if (state() === 'sent') {
                        Thank you. We will contact you at
                        <b>{{ answers().email }}</b
                        >.
                    } @else {
                        The form works, but nothing was sent to Mountain SOL.
                    }
                </p>
                <h2>Share it with your students</h2>
                <p>
                    Students can read about topics and make their videos on
                    their phones at <b>{{ address }}</b
                    >. They don’t need to register with Mountain SOL.
                </p>
            </div>
            <div class="foot">
                <button type="button" class="go" (click)="share()">
                    Share the link
                </button>
                <a class="alt" routerLink="/slingshot">Go to the video maker</a>
            </div>
        } @else {
            <form class="scroll" novalidate (submit)="send($event)">
                <h1>Register your class or group</h1>
                <p>
                    Are you with a West Virginia middle or high school, a home
                    school, an after-school organization or club, or another
                    youth organization? Tell us about your group and we will
                    contact you to help your students take part.
                </p>
                <p>
                    We are offering stipends for teachers who submit more than 4
                    videos.
                </p>
                @for (field of fields; track field.key) {
                    <div class="field">
                        <label [for]="field.key">{{ field.label }}</label>
                        @if (field.hint) {
                            <small [id]="field.key + '-hint'">{{
                                field.hint
                            }}</small>
                        }
                        <input
                            #input
                            [id]="field.key"
                            [name]="field.key"
                            [type]="field.type"
                            [autocomplete]="field.autocomplete"
                            [value]="answers()[field.key]"
                            [attr.aria-invalid]="!!problems()[field.key]"
                            [attr.aria-describedby]="
                                (field.hint ? field.key + '-hint ' : '') +
                                field.key +
                                '-problem'
                            "
                            (input)="write(field.key, input.value)"
                        />
                        <span class="problem" [id]="field.key + '-problem'">{{
                            problems()[field.key]
                        }}</span>
                    </div>
                }
                <fieldset>
                    <legend>
                        How many videos do you hope to submit?
                        <small>Optional</small>
                    </legend>
                    <div class="line options">
                        @for (choice of videoChoices; track choice) {
                            <button
                                type="button"
                                class="pill"
                                [attr.aria-pressed]="
                                    answers().videos === choice
                                "
                                (click)="chooseVideos(choice)"
                            >
                                {{ choice }}
                            </button>
                        }
                    </div>
                </fieldset>
                <div class="field">
                    <label for="questions"
                        >Do you have any questions for us?
                        <small>Optional</small></label
                    >
                    <textarea
                        #questions
                        id="questions"
                        rows="3"
                        maxlength="2000"
                        [value]="answers().questions"
                        (input)="write('questions', questions.value)"
                    ></textarea>
                </div>
                <small
                    >Mountain SOL uses this only to contact you about the
                    Slingshot Challenge.</small
                >
                @if (state() === 'failed') {
                    <section #failure class="panel" role="alert" tabindex="-1">
                        <h2>Your registration wasn’t sent</h2>
                        <p>
                            Your answers are still here, so you can try again.
                            You can also use
                            <a target="_blank" rel="noopener" [href]="form"
                                >our Google Form</a
                            >
                            or email
                            <a href="mailto:slingshotchallenge@mountainsol.org"
                                >slingshotchallenge&#64;mountainsol.org</a
                            >.
                        </p>
                    </section>
                }
                <button
                    type="submit"
                    class="go"
                    [disabled]="state() === 'sending'"
                >
                    {{ state() === 'sending' ? 'Sending…' : 'Register' }}
                </button>
            </form>
        }
    `,
    styles: `
        .top {
            display: flex;
            align-items: center;
            gap: 14px;
            margin-top: calc(-1 * env(safe-area-inset-top));
            padding: calc(12px + env(safe-area-inset-top)) 16px 8px;
            font-size: 15px;
            font-weight: 700;
        }
        .top .round {
            background: var(--blue-dark);
        }
        form {
            margin: 0;
        }
        .field,
        fieldset {
            display: grid;
            gap: 6px;
            margin: 0;
            padding: 0;
            border: 0;
        }
        label,
        legend {
            padding: 0;
            font-weight: 700;
        }
        label small,
        legend small {
            font-weight: 500;
        }
        input {
            width: 100%;
            min-height: 52px;
            padding: 12px 16px;
            border: 2px solid #8ba3b0;
            border-radius: 14px;
            background: var(--field);
        }
        input:focus {
            border-color: var(--accent);
            outline: none;
        }
        [aria-invalid='true'] {
            border-color: var(--bad);
        }
        .problem {
            color: var(--bad);
            font-size: 15px;
            font-weight: 700;
        }
        .problem:empty {
            display: none;
        }
        .options {
            flex-wrap: wrap;
            margin-top: 6px;
        }
        .pill[aria-pressed='true'] {
            background: var(--blue);
            color: #fff;
        }
        .panel h2 {
            --size: 22px;
        }
    `,
})
export class GroupComponent {
    private readonly functions = inject(FIRE_FUNCTIONS);
    private readonly notices = inject(Notices);
    private readonly document = inject(DOCUMENT);
    private readonly focus = injectFocus();
    private readonly failure = viewChild<ElementRef<HTMLElement>>('failure');

    protected readonly fields = FIELDS;
    protected readonly videoChoices = VIDEOS;
    protected readonly form = FORM;
    protected readonly address = `${this.document.location.host}/slingshot`;

    protected readonly answers = signal<SlingshotGroup>({
        name: '',
        email: '',
        phone: '',
        organization: '',
        address: '',
        questions: '',
        videos: '',
    });
    protected readonly state = signal<State>('writing');
    protected readonly isDone = computed(() =>
        ['sent', 'tested'].includes(this.state())
    );
    private readonly wasChecked = signal(false);
    /** Quiet until they first try to send, then up to date as they type. */
    protected readonly problems = computed(() => {
        const answers = this.answers();
        const problems: Partial<Record<Field['key'], string>> = {};
        if (!this.wasChecked()) return problems;
        for (const { key, problem } of FIELDS) {
            const answer = answers[key].trim();
            if (!answer || (key === 'email' && !EMAIL.test(answer))) {
                problems[key] = problem;
            }
        }
        return problems;
    });

    protected write(key: keyof SlingshotGroup, answer: string): void {
        this.answers.update((answers) => ({ ...answers, [key]: answer }));
    }

    protected chooseVideos(choice: string): void {
        this.write('videos', this.answers().videos === choice ? '' : choice);
    }

    protected async send(event: Event): Promise<void> {
        event.preventDefault();
        if (this.state() === 'sending') return;
        this.wasChecked.set(true);
        const first = FIELDS.find(({ key }) => this.problems()[key]);
        if (first) {
            this.focus(`#${first.key}`);
            this.document
                .getElementById(first.key)
                ?.scrollIntoView({ block: 'center' });
            return;
        }
        this.state.set('sending');
        try {
            const { data } = await this.functions.httpsCallable(
                'registerSlingshotGroup'
            )(this.answers());
            const { wasSent } = data as RegisterSlingshotGroupResponse;
            this.state.set(wasSent ? 'sent' : 'tested');
            this.focus('h1');
        } catch {
            this.state.set('failed');
            setTimeout(() => this.failure()?.nativeElement.focus());
        }
    }

    protected async share(): Promise<void> {
        const { navigator, location } = this.document.defaultView ?? window;
        const url = `${location.origin}/slingshot`;
        const text =
            'Make a 1-minute video for the National Geographic Slingshot Challenge.';
        try {
            if (navigator.share) await navigator.share({ url, text });
            else {
                await navigator.clipboard.writeText(url);
                this.notices.show('The link is copied.');
            }
        } catch (error) {
            if ((error as DOMException).name !== 'AbortError') {
                this.notices.show(`The link is ${url}`);
            }
        }
    }
}
