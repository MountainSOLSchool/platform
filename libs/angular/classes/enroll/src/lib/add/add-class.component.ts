import {
    ChangeDetectionStrategy,
    Component,
    effect,
    inject,
    untracked,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { DetailsLoadingComponent } from '../details/details-loading.component';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';

/** Chooses the child for a returning parent, then goes on to the classes. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-add-class',
    imports: [DetailsLoadingComponent],
    template: `<sol-details-loading />`,
})
export class AddClassComponent {
    private readonly store = inject(FamilyStore);
    private readonly enroll = inject(EnrollStore);
    private readonly router = inject(Router);
    private readonly childId =
        inject(ActivatedRoute).snapshot.paramMap.get('child');

    constructor() {
        const waiting = effect(() => {
            if (!this.store.loaded.hasValue()) return;
            waiting.destroy();
            untracked(() => this.start());
        });
    }

    private async start(): Promise<void> {
        const children = this.store.children();
        const child = this.childId
            ? children.find(({ id }) => id === this.childId)
            : children.length === 1
              ? children[0]
              : undefined;
        // Another account's child, or several to choose from, isn't ready.
        const isReady = !!child && (await this.choose(child.id));
        if (isReady) this.enroll.startAdding();
        await this.router.navigate(
            [isReady ? '/enroll/classes' : '/enroll/who'],
            {
                replaceUrl: true,
            }
        );
    }

    /** When it can't be saved, an earlier choice of child still stands. */
    private async choose(childId: string): Promise<boolean> {
        try {
            await this.store.chooseGoing([childId]);
            return true;
        } catch {
            return false;
        }
    }
}
