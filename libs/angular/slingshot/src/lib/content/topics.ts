import type { Topic, TopicId } from '../model';

/** The five Slingshot Challenge areas. */
export const TOPICS: Topic[] = [
    { id: 'nature', name: 'Protect nature', color: '#B6F03C' },
    { id: 'ocean', name: 'Restore the ocean', color: '#4FB4FF' },
    { id: 'waste', name: 'Reduce waste', color: '#FF7A3D' },
    { id: 'climate', name: 'Address climate change', color: '#FF8FC7' },
    { id: 'air', name: 'Clean the air', color: '#C9B6FF' },
];

export function topicOf(id: TopicId): Topic {
    return TOPICS.find((topic) => topic.id === id) ?? TOPICS[0];
}
