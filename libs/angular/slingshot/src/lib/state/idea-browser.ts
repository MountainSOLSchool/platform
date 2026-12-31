import { computed, Injectable, linkedSignal, signal } from '@angular/core';
import { IDEAS } from '../content/ideas';
import type { TopicId } from '../model';

/** Where someone is in the idea cards, kept while they look at one. */
@Injectable()
export class IdeaBrowser {
    readonly topic = signal<TopicId | undefined>(undefined);
    readonly ideas = computed(() => {
        const topic = this.topic();
        return topic ? IDEAS.filter((idea) => idea.topic === topic) : IDEAS;
    });
    /** Which card is in front. A new topic starts at its first card. */
    readonly position = linkedSignal({
        source: this.topic,
        computation: () => 0,
    });

    surprise(): string {
        const ideas = this.ideas();
        const step = 1 + Math.floor(Math.random() * (ideas.length - 1));
        this.position.update((position) => (position + step) % ideas.length);
        return ideas[this.position()].id;
    }
}
