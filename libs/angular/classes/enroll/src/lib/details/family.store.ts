import {
    computed,
    DestroyRef,
    DOCUMENT,
    inject,
    Injectable,
    signal,
} from '@angular/core';
import {
    rxResource,
    takeUntilDestroyed,
    toSignal,
} from '@angular/core/rxjs-interop';
import { UserService } from '@sol/auth/user';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { FamilyChild, FamilyProblem } from '@sol/student/domain';
import type {
    GetFamilyResponse,
    RefusedAnswers,
    RemoveChildRequest,
    SaveChildRequest,
    SaveFamilyProgressRequest,
    SaveFamilyRequest,
    SignPermissionsRequest,
} from '@sol/ts/firebase/api-types';
import { firstValueFrom, fromEvent } from 'rxjs';
import { requestOrThrow } from '@sol/angular/request';
import { Answers, isDone } from './answers';
import { childScreens } from './child-screens';
import { FAMILY_SCREENS } from './family-screens';
import type { Screen } from './screen';

/** A screen in the list of details, and whether there's more to do on it. */
export interface DetailsEntry {
    screen: Screen;
    link: Array<string>;
    child?: FamilyChild;
    isDone: boolean;
    hasUnfinished: boolean;
    /** On file, but the parent has to say it's still right. */
    needsReview: boolean;
}

const PAUSE_IN_TYPING_MS = 700;
/** The family's own sections, among those reviewed for each child. */
const FAMILY = 'family';

/** The signed-in family and their enrollment. Provided on the enroll route. */
@Injectable()
export class FamilyStore {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly document = inject(DOCUMENT);
    private readonly user = toSignal(inject(UserService).getUser());

    readonly accountEmail = computed(() => this.user()?.email ?? '');

    /** Keyed by account, so signing in as someone else never shows this one. */
    readonly loaded = rxResource({
        params: () => this.user()?.uid,
        stream: () =>
            requestOrThrow<GetFamilyResponse>(this.functions, 'getFamily'),
    });
    private readonly current = computed(() =>
        this.loaded.hasValue() ? this.loaded.value() : undefined
    );
    readonly family = computed(() => this.current()?.family ?? {});
    readonly children = computed(() => this.current()?.children ?? []);

    /** An only child is assumed to be going; with more, the parent says who. */
    readonly going = computed(() => {
        const children = this.children();
        const chosen = this.current()?.progress.going;
        return chosen
            ? children.filter(({ id }) => chosen.includes(id))
            : children.length === 1
              ? children
              : [];
    });

    /** Said by the parent, not assumed. */
    readonly hasChosenGoing = computed(
        () => !!this.current()?.progress.going?.length
    );

    /** Children by the class they're taking. Empty until the parent says. */
    readonly taking = computed(() => this.current()?.progress.taking ?? {});

    /** Someone going has details nobody has checked in two years. */
    readonly isReviewDue = computed(() =>
        this.going().some((child) => child.isReviewDue)
    );

    readonly familyEntries = computed<Array<DetailsEntry>>(() =>
        FAMILY_SCREENS.map((screen) => ({
            screen,
            link: ['/enroll/details', screen.id],
            isDone: isDone(screen, this.family()),
            hasUnfinished: !!this.unfinished(screen.key),
            needsReview: this.isReviewDue() && !this.isReviewed(FAMILY, screen),
        }))
    );
    readonly childEntries = computed(() =>
        this.going().map((child) => ({
            child,
            entries: childScreens(child).map((screen): DetailsEntry => ({
                screen,
                child,
                link: ['/enroll/details/child', child.id, screen.id],
                isDone: isDone(screen, child.details),
                hasUnfinished: !!this.unfinished(screen.key),
                needsReview:
                    child.isReviewDue && !this.isReviewed(child.id, screen),
            })),
        }))
    );
    readonly entries = computed(() => [
        ...this.familyEntries(),
        ...this.childEntries().flatMap(({ entries }) => entries),
    ]);
    readonly nextEntry = computed(() => this.entries().find(needsWork));

    /** Only when it covers everyone who's going. */
    readonly signature = computed(() => {
        const signature = this.current()?.progress.signature;
        const going = this.going();
        return going.length > 0 &&
            going.every(({ id }) => signature?.childIds.includes(id))
            ? signature
            : undefined;
    });

    /**
     * Typed in this visit but not saved, for one account. Nothing means it has
     * been saved or thrown away since the family was loaded.
     */
    private readonly typed = signal<{
        uid?: string;
        answers: Record<string, Answers | undefined>;
    }>({ answers: {} });
    /** Screens the server hasn't been told about yet. */
    private readonly unsent = new Set<string>();
    private timer: ReturnType<typeof setTimeout> | undefined;
    /** One request at a time, so older answers can't replace newer ones. */
    private lastRequest: Promise<unknown> = Promise.resolve();

    constructor() {
        // Phones often close a page without warning once it's out of sight.
        fromEvent(this.document, 'visibilitychange')
            .pipe(takeUntilDestroyed())
            .subscribe(() => {
                if (this.document.visibilityState === 'hidden') {
                    this.sendUnfinished();
                }
            });
        inject(DestroyRef).onDestroy(() => this.sendUnfinished());
    }

    /** Answers typed but not saved: in this visit, or an earlier one. */
    unfinished(key: string): Answers | undefined {
        const { uid, answers } = this.typed();
        return uid === this.user()?.uid && key in answers
            ? answers[key]
            : (this.current()?.progress.unfinished[key] as Answers | undefined);
    }

    keepUnfinished(key: string, answers: Answers): void {
        this.setTyped(key, answers);
        this.unsent.add(key);
        clearTimeout(this.timer);
        this.timer = setTimeout(
            () => this.sendUnfinished(),
            PAUSE_IN_TYPING_MS
        );
    }

    /** The entry to fill in after this one. Reviewing happens in the list. */
    entryAfter(key: string): DetailsEntry | undefined {
        const entries = this.entries();
        const position = entries.findIndex(({ screen }) => screen.key === key);
        return entries
            .slice(position + 1)
            .find((entry) => needsWork(entry) && !isOnlyReview(entry));
    }

    /** The problems the server found, if any. Throws when it can't be reached. */
    saveFamily(
        screen: Screen,
        request: SaveFamilyRequest
    ): Promise<Array<FamilyProblem>> {
        return this.save('saveFamily', screen.key, request);
    }

    saveChild(
        screen: Screen,
        request: SaveChildRequest
    ): Promise<Array<FamilyProblem>> {
        return this.save('saveChild', screen.key, request);
    }

    /** The problems the server found, if any. Throws when it can't be reached. */
    async sign(request: SignPermissionsRequest): Promise<Array<FamilyProblem>> {
        const response = await this.inTurn(() =>
            this.request<GetFamilyResponse | RefusedAnswers>(
                'signPermissions',
                request
            )
        );
        if ('problems' in response) return response.problems;
        this.loaded.set(response);
        return [];
    }

    /** The parent has read what's on file and says it's still right. */
    async confirm({ screen, child }: DetailsEntry): Promise<void> {
        const { sections } = screen;
        await this.sendProgress({
            confirmed: { ...(child && { childId: child.id }), sections },
        });
        const owner = child?.id ?? FAMILY;
        this.loaded.update(
            (current) =>
                current && {
                    ...current,
                    progress: {
                        ...current.progress,
                        reviewed: {
                            ...current.progress.reviewed,
                            [owner]: [
                                ...(current.progress.reviewed[owner] ?? []),
                                ...sections,
                            ],
                        },
                    },
                }
        );
    }

    async chooseGoing(childIds: Array<string>): Promise<void> {
        const before = this.current()?.progress.going;
        this.setGoing(childIds);
        try {
            await this.sendProgress({ going: childIds });
        } catch (error) {
            this.setGoing(before);
            throw error;
        }
    }

    async chooseTaking(taking: Record<string, Array<string>>): Promise<void> {
        const before = this.taking();
        this.setTaking(taking);
        try {
            await this.sendProgress({ taking });
        } catch (error) {
            this.setTaking(before);
            throw error;
        }
    }

    async removeChild(childId: string): Promise<void> {
        const request: RemoveChildRequest = { childId };
        await this.inTurn(() => this.request('removeChild', request));
        this.loaded.update(
            (current) =>
                current && {
                    ...current,
                    children: current.children.filter(
                        ({ id }) => id !== childId
                    ),
                }
        );
    }

    private isReviewed(owner: string, { sections }: Screen): boolean {
        const reviewed = this.current()?.progress.reviewed[owner] ?? [];
        return sections.every((section) => reviewed.includes(section));
    }

    private async save(
        name: 'saveFamily' | 'saveChild',
        key: string,
        request: SaveFamilyRequest | SaveChildRequest
    ): Promise<Array<FamilyProblem>> {
        this.unsent.delete(key);
        try {
            const response = await this.inTurn(() =>
                this.request<GetFamilyResponse | RefusedAnswers>(name, {
                    ...request,
                    screen: key,
                })
            );
            if ('problems' in response) return response.problems;
            this.loaded.set(response);
            this.setTyped(key, undefined);
            return [];
        } catch (error) {
            this.unsent.add(key);
            throw error;
        }
    }

    private sendUnfinished(): void {
        clearTimeout(this.timer);
        const { uid, answers } = this.typed();
        const screens = [...this.unsent];
        this.unsent.clear();
        // Never under another account that has signed in since.
        if (!uid || uid !== this.user()?.uid) return;
        for (const screen of screens) {
            this.sendProgress({
                unfinished: { screen, answers: answers[screen] },
            }).catch(() => this.unsent.add(screen));
        }
    }

    private sendProgress(request: SaveFamilyProgressRequest): Promise<unknown> {
        return this.inTurn(() => this.request('saveFamilyProgress', request));
    }

    private inTurn<T>(send: () => Promise<T>): Promise<T> {
        const uid = this.user()?.uid;
        const result = this.lastRequest.then(() => {
            if (this.user()?.uid !== uid) throw new Error('Account changed');
            return send();
        });
        this.lastRequest = result.catch(() => undefined);
        return result;
    }

    private request<T>(name: string, body: object): Promise<T> {
        return firstValueFrom(requestOrThrow<T>(this.functions, name, body));
    }

    private setTyped(key: string, answers: Answers | undefined): void {
        const uid = this.user()?.uid;
        this.typed.update((typed) => ({
            uid,
            answers: {
                ...(typed.uid === uid ? typed.answers : {}),
                [key]: answers,
            },
        }));
    }

    private setTaking(taking: Record<string, Array<string>>): void {
        this.loaded.update(
            (current) =>
                current && {
                    ...current,
                    progress: { ...current.progress, taking },
                }
        );
    }

    private setGoing(going: Array<string> | undefined): void {
        this.loaded.update(
            (current) =>
                current && {
                    ...current,
                    progress: { ...current.progress, going },
                }
        );
    }
}

const needsWork = ({
    isDone,
    hasUnfinished,
    needsReview,
}: DetailsEntry): boolean => !isDone || hasUnfinished || needsReview;

/** Nothing to fill in: only a yes or a change. */
export const isOnlyReview = ({
    isDone,
    hasUnfinished,
    needsReview,
}: DetailsEntry): boolean => needsReview && isDone && !hasUnfinished;
