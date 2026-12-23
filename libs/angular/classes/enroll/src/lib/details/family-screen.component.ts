import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    linkedSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import type { AlsoUpdate, Family, FamilySection } from '@sol/student/domain';
import { map } from 'rxjs';
import { AnswerFormComponent, Suggestions } from './answer-form.component';
import {
    Answers,
    describeSection,
    finishAnswers,
    followContact,
    listAt,
    startAnswers,
} from './answers';
import { DetailsLoadingComponent } from './details-loading.component';
import { findScreen } from './family-screens';
import { FamilyStore } from './family.store';
import { NotFoundComponent } from './not-found.component';
import { savingScreen } from './saving';

/** A child who has their own version of something on this screen. */
interface Difference {
    section: FamilySection;
    childId: string;
    name: string;
    theirs: Array<string>;
}

const SECTION_NAMES: Record<FamilySection, string> = {
    contact: 'contact details',
    address: 'home address',
    guardians: 'parents and guardians',
    emergencyContacts: 'emergency contacts',
    pickup: 'pickup details',
    doctor: 'doctor',
    insurance: 'insurance',
};

@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-family-screen',
    imports: [AnswerFormComponent, DetailsLoadingComponent, NotFoundComponent],
    template: `
        @if (!screen()) {
            <sol-details-not-found />
        } @else if (!store.loaded.hasValue()) {
            <sol-details-loading />
        } @else if (screen(); as current) {
            <sol-answer-form
                [screen]="current"
                [answers]="answers()"
                [suggestions]="pickupSuggestions()"
                [isSaving]="saving.isSaving()"
                [couldNotSave]="saving.couldNotSave()"
                (answersChange)="change($event)"
                (save)="save()"
            >
                @for (
                    difference of differences();
                    track difference.childId + difference.section
                ) {
                    <fieldset class="difference">
                        <legend>
                            {{ difference.name }} has different
                            {{ sectionNames[difference.section] }}
                        </legend>
                        <div>
                            @for (line of difference.theirs; track $index) {
                                <p>{{ line }}</p>
                            }
                        </div>
                        <div class="choices">
                            <button
                                type="button"
                                [attr.aria-pressed]="!isIncluded(difference)"
                                (click)="include(difference, false)"
                            >
                                Keep {{ difference.name }}'s
                            </button>
                            <button
                                type="button"
                                [attr.aria-pressed]="isIncluded(difference)"
                                (click)="include(difference, true)"
                            >
                                Use the ones above
                            </button>
                        </div>
                    </fieldset>
                }
            </sol-answer-form>
        }
    `,
    styleUrls: [
        './details.css',
        './fields.css',
        './family-screen.component.css',
    ],
})
export class FamilyScreenComponent {
    protected readonly store = inject(FamilyStore);
    protected readonly sectionNames = SECTION_NAMES;

    private readonly screenId = toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get('screen') ?? undefined)
        )
    );
    protected readonly screen = computed(() => findScreen(this.screenId()));
    protected readonly saving = savingScreen(this.screenId);

    protected readonly answers = linkedSignal<Answers>(() => {
        const screen = this.screen();
        if (!screen || !this.store.loaded.hasValue()) return {};
        return (
            this.store.unfinished(screen.key) ??
            startAnswers(screen, this.store.family(), this.store.accountEmail())
        );
    });

    /** Emergency contacts who could be allowed to pick up, with one tap. */
    protected readonly pickupSuggestions = computed<Suggestions | undefined>(
        () => {
            if (this.screen()?.id !== 'pickup') return undefined;
            const path = 'pickup.people';
            const names = listAt(this.answers(), path).map((person) =>
                simplified((person as { name: string }).name)
            );
            return {
                path,
                label: 'Your emergency contacts',
                items: (this.store.family().emergencyContacts ?? []).filter(
                    ({ name }) => !names.includes(simplified(name))
                ),
            };
        }
    );

    protected readonly differences = computed<Array<Difference>>(() => {
        const sections = this.screen()?.sections ?? [];
        return this.store.children().flatMap((child) =>
            sections
                .filter((section) => child.different[section])
                .map((section) => ({
                    section,
                    childId: child.id,
                    name: child.firstName,
                    theirs: describeSection(section, child.different),
                }))
        );
    });
    private readonly alsoUpdate = linkedSignal<string | undefined, AlsoUpdate>({
        source: this.screenId,
        computation: () => ({}),
    });

    protected isIncluded({ section, childId }: Difference): boolean {
        return !!this.alsoUpdate()[section]?.includes(childId);
    }

    protected include(
        { section, childId }: Difference,
        isIncluded: boolean
    ): void {
        this.alsoUpdate.update((chosen) => {
            const others = (chosen[section] ?? []).filter(
                (id) => id !== childId
            );
            return {
                ...chosen,
                [section]: isIncluded ? [...others, childId] : others,
            };
        });
    }

    protected change(answers: Answers): void {
        this.answers.set(answers);
        const screen = this.screen();
        if (screen) this.store.keepUnfinished(screen.key, answers);
    }

    protected async save(): Promise<void> {
        const screen = this.screen();
        if (!screen) return;
        await this.saving.saveThenGo(
            () =>
                this.store.saveFamily(screen, {
                    changes: this.changesToSave(),
                    alsoUpdate: this.alsoUpdate(),
                    shown: screen.sections,
                }),
            () => this.store.entryAfter(screen.key)?.link ?? ['/enroll/details']
        );
    }

    private changesToSave(): Partial<Family> {
        const screen = this.screen();
        const changes = screen ? finishAnswers(screen, this.answers()) : {};
        const { contact, guardians } = this.store.family();
        const followed =
            changes.contact &&
            followContact(contact, changes.contact, guardians);
        return followed ? { ...changes, guardians: followed } : changes;
    }
}

const simplified = (name: string | undefined) =>
    (name ?? '').trim().toLowerCase();
