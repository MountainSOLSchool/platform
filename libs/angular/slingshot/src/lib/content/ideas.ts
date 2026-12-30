import type { Idea } from '../model';
import { AIR_IDEAS } from './ideas-air';
import { CLIMATE_IDEAS } from './ideas-climate';
import { NATURE_IDEAS } from './ideas-nature';
import { OCEAN_IDEAS } from './ideas-ocean';
import { WASTE_IDEAS } from './ideas-waste';

const byTopic = [
    NATURE_IDEAS,
    OCEAN_IDEAS,
    WASTE_IDEAS,
    CLIMATE_IDEAS,
    AIR_IDEAS,
];

/** The topics take turns, so the first few cards show how wide the choice is. */
export const IDEAS: Idea[] = Array.from(
    { length: Math.max(...byTopic.map((ideas) => ideas.length)) },
    (_, turn) => byTopic.flatMap((ideas) => ideas.slice(turn, turn + 1))
).flat();

export function ideaOf(id: string): Idea | undefined {
    return IDEAS.find((idea) => idea.id === id);
}

export function drawingOf(idea: Idea): string {
    return `/assets/slingshot/ideas/${idea.id}.svg`;
}

export { WINNERS } from './winners';
