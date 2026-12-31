import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { stageLink } from './project';
import { injectProjectIfAny } from './route-state';
import { SlingshotStore } from './slingshot-store';

/** Gives the open video this topic, or a new one, and goes on to planning. */
export function injectChooseIdea(): (ideaId: string) => Promise<void> {
    const router = inject(Router);
    const store = inject(SlingshotStore);
    const open = injectProjectIfAny();
    return async (ideaId) => {
        await store.ready;
        const { id } = open() ?? store.start();
        store.chooseIdea(id, ideaId);
        const project = store.find(id);
        const link = project && stageLink(project, 1);
        if (link && 'path' in link) await router.navigate(link.path);
    };
}
