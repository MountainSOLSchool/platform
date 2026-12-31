import { LAYOUTS } from './layouts';
import { STORYBOARDS } from './storyboards';

it.each(LAYOUTS)('draws every scene of “$name”', ({ id, scenes }) => {
    expect(STORYBOARDS[id]).toHaveLength(scenes.length);
});
