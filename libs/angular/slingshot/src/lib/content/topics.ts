import type { Topic, TopicId } from '../model';

/** The five Slingshot Challenge areas. */
export const TOPICS: Topic[] = [
    { id: 'nature', name: 'Protect Nature', color: '#9AD36A' },
    { id: 'ocean', name: 'Restore the Ocean', color: '#6FB7DC' },
    { id: 'waste', name: 'Reduce Waste', color: '#EE9A6B' },
    { id: 'climate', name: 'Address Climate Change', color: '#F2A9B8' },
    { id: 'air', name: 'Clean the Air', color: '#BDBDE6' },
];

export function topicOf(id: TopicId): Topic {
    return TOPICS.find((topic) => topic.id === id) ?? TOPICS[0];
}
