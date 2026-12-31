import {
    Component,
    computed,
    DestroyRef,
    DOCUMENT,
    inject,
    signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { packDraft } from '../movie';
import { fileName } from '../state/file-name';
import { Notices } from '../state/notices';
import { injectProject } from '../state/route-state';
import { IconComponent } from './parts/icon.component';

/** Larger than most phones can text or email. */
const LARGE_BYTES = 20_000_000;

@Component({
    selector: 'sol-slingshot-move',
    imports: [IconComponent, RouterLink],
    template: `
        <div class="top">
            <a class="round" routerLink=".." aria-label="Back">
                <sol-icon name="back" />
            </a>
        </div>
        <div class="scroll">
            <h1>Continue on another phone</h1>
            <p>
                Put this draft in one file, with your script, your scenes and
                your voice recordings. Send the file to yourself or a teammate,
                and open it on the other phone.
            </p>
            @if (file(); as file) {
                <p>
                    <b>{{ title() }}</b
                    ><br />
                    {{ size() }}
                </p>
                @if (file.size > largeBytes) {
                    <p>
                        This file may be too big to text or email. AirDrop,
                        Quick Share or Google Drive will work better.
                    </p>
                }
            } @else if (hasFailed()) {
                <p role="alert">
                    The file couldn’t be made. Close other apps, then open this
                    page again. Your draft is still saved here.
                </p>
            } @else {
                <p role="status">Getting your file ready…</p>
            }
            <section class="panel">
                <h2>On the other phone</h2>
                <ol>
                    <li>
                        Save the file to the phone. In Messages, press and hold
                        it, then choose Save.
                    </li>
                    <li>
                        Go to <b>{{ address }}</b> in the web browser.
                    </li>
                    <li>Tap <b>Open a saved draft</b> and choose the file.</li>
                </ol>
            </section>
            <p>
                <small
                    >After that you have two separate copies. Changes on one
                    phone don’t show up on the other.</small
                >
            </p>
        </div>
        <div class="foot">
            @if (canShare()) {
                <button type="button" class="go" (click)="share(toMyself)">
                    Send it to myself
                </button>
                <button type="button" class="alt" (click)="share(toTeammate)">
                    Send it to someone else
                </button>
            } @else {
                <button
                    type="button"
                    class="go"
                    [disabled]="!file()"
                    (click)="download()"
                >
                    Save the file
                </button>
            }
        </div>
    `,
    styles: `
        .top {
            padding: 14px 16px 6px;
        }
        h2 {
            --size: 22px;
        }
        ol {
            display: grid;
            gap: 10px;
            margin: 0;
            padding-left: 22px;
        }
    `,
})
export class MoveComponent {
    private readonly notices = inject(Notices);
    private readonly document = inject(DOCUMENT);
    private readonly navigator = this.document.defaultView?.navigator;

    private readonly project = injectProject();
    protected readonly largeBytes = LARGE_BYTES;
    protected readonly address = `${this.document.location.host}/slingshot`;
    protected readonly toMyself = `My Slingshot video draft. To open it on another phone, save this file, then go to ${this.document.location.origin}/slingshot and tap “Open a saved draft.”`;
    protected readonly toTeammate = `Here is our Slingshot video draft. Save this file, then go to ${this.document.location.origin}/slingshot and tap “Open a saved draft.”`;

    protected readonly title = computed(
        () => this.project().title || 'My video'
    );
    /** Made before they tap, because sharing has to start right from a tap. */
    protected readonly file = signal<File | undefined>(undefined);
    protected readonly hasFailed = signal(false);
    protected readonly size = computed(() => {
        const megabytes = (this.file()?.size ?? 0) / 1_000_000;
        return megabytes < 1 ? 'Less than 1 MB' : `${Math.round(megabytes)} MB`;
    });
    protected readonly canShare = computed(() => {
        const file = this.file();
        return !!file && !!this.navigator?.canShare?.({ files: [file] });
    });

    constructor() {
        let hasLeft = false;
        inject(DestroyRef).onDestroy(() => (hasLeft = true));
        packDraft(this.project()).then(
            (zip) => {
                if (hasLeft) return;
                const name = fileName(this.project().title, 'zip');
                this.file.set(new File([zip], name, { type: zip.type }));
            },
            () => this.hasFailed.set(true)
        );
    }

    protected async share(text: string): Promise<void> {
        const file = this.file();
        if (!file || !this.navigator) return;
        try {
            await this.navigator.share({ files: [file], text });
        } catch (error) {
            if ((error as DOMException).name !== 'AbortError') this.download();
        }
    }

    protected download(): void {
        const file = this.file();
        if (!file) return;
        const link = this.document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
        this.notices.show(
            'The file is in your downloads. Email it, or put it in Google Drive, to open it on another phone.'
        );
    }
}
