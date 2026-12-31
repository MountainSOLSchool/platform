import type { Idea } from '../model';
import { AIR_IDEAS } from './ideas-air';
import { CLIMATE_IDEAS } from './ideas-climate';
import { NATURE_IDEAS } from './ideas-nature';
import { PHOTOS } from './idea-photos';
import { neighborsOf } from './neighbors';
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
const inTurns: Idea[] = Array.from(
    { length: Math.max(...byTopic.map((ideas) => ideas.length)) },
    (_, turn) => byTopic.flatMap((ideas) => ideas.slice(turn, turn + 1))
).flat();

const isOurs = ({ id }: Idea) =>
    neighborsOf(id).some(({ kind }) => kind === 'ours');

/** What Mountain SOL's own students worked on comes first. */
export const IDEAS: Idea[] = [
    ...inTurns.filter(isOurs),
    ...inTurns.filter((idea) => !isOurs(idea)),
];

export function ideaOf(id: string): Idea | undefined {
    return IDEAS.find((idea) => idea.id === id);
}

/** A real photo, or a drawing for those that have none yet. */
export function pictureOf({ id }: Idea): string {
    return `/assets/slingshot/ideas/${id}.${PHOTOS[id] ? 'webp' : 'svg'}`;
}

export { WINNERS } from './winners';
