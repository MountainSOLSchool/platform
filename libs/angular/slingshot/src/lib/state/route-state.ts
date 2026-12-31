import {
    computed,
    effect,
    inject,
    linkedSignal,
    signal,
    type Signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import {
    ActivatedRoute,
    type CanActivateFn,
    Router,
    type UrlTree,
} from '@angular/router';
import { map } from 'rxjs';
import { ideaOf } from '../content/ideas';
import { QUESTIONS } from '../content/questions';
import type { Project } from '../model';
import { Notices } from './notices';
import { blankProject } from './project';
import { SlingshotStore } from './slingshot-store';

export function injectParam(name: string): Signal<string> {
    return toSignal(
        inject(ActivatedRoute).paramMap.pipe(
            map((params) => params.get(name) ?? '')
        ),
        { requireSync: true }
    );
}

/** The project in the address. Guards make sure there is one. */
export function injectProject(): Signal<Project> {
    const store = inject(SlingshotStore);
    const id = injectParam('projectId');
    const router = inject(Router);
    const notices = inject(Notices);
    const found = computed(() => store.find(id()));
    effect(() => {
        if (found()) return;
        // Only another tab can delete it while this page is open.
        notices.show('That video was deleted.');
        void router.navigate(['/slingshot'], { replaceUrl: true });
    });
    // Until then the page keeps what it had, so nothing on it breaks.
    return linkedSignal<Project | undefined, Project>({
        source: found,
        computation: (project, before) =>
            project ?? before?.value ?? blankProject(id()),
    }).asReadonly();
}

/** Topics can be read before there's a video to choose one for. */
export function injectProjectIfAny(): Signal<Project | undefined> {
    const { paramMap } = inject(ActivatedRoute).snapshot;
    return paramMap.has('projectId') ? injectProject() : signal(undefined);
}

/** Addresses count from 1, lists from 0. */
export function injectPosition(name: string): Signal<number> {
    const number = injectParam(name);
    return computed(() => Number(number()) - 1);
}

type Check = (
    project: Project,
    param: (name: string) => string
) => string[] | undefined;

/** Sends old or mistyped addresses to the nearest page that exists. */
function projectGuard(redirectTo: Check): CanActivateFn {
    return async (route): Promise<boolean | UrlTree> => {
        const store = inject(SlingshotStore);
        const router = inject(Router);
        await store.ready;
        const project = store.find(route.paramMap.get('projectId') ?? '');
        if (!project) return router.createUrlTree(['/slingshot']);
        const path = redirectTo(
            project,
            (name) => route.paramMap.get(name) ?? ''
        );
        return path
            ? router.createUrlTree(['/slingshot', project.id, ...path])
            : true;
    };
}

export const projectExists = projectGuard(() => undefined);

export const ideaExists = projectGuard((_, param) =>
    ideaOf(param('ideaId')) ? undefined : ['ideas']
);

export const topicExists: CanActivateFn = (route) =>
    !!ideaOf(route.paramMap.get('ideaId') ?? '') ||
    inject(Router).createUrlTree(['/slingshot', 'topics']);

export const questionExists = projectGuard((_, param) =>
    QUESTIONS[Number(param('question')) - 1] ? undefined : ['plan', '1']
);

export const hasScenes = projectGuard(({ scenes }) =>
    scenes.length ? undefined : []
);

export const sceneExists = projectGuard(({ scenes }, param) => {
    if (!scenes.length) return [];
    return scenes[Number(param('scene')) - 1] ? undefined : ['film'];
});
