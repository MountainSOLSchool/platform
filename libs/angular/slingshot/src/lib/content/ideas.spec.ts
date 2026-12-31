import { IDEAS } from './ideas';
import { neighborsOf } from './neighbors';

it.each(IDEAS)('has a video and questions for “$name”', ({ videos, look }) => {
    expect(videos.length).toBeGreaterThan(0);
    expect(look.length).toBeGreaterThan(0);
});

it.each(IDEAS)('has someone nearby behind “$name”', ({ id }) => {
    expect(neighborsOf(id).length).toBeGreaterThan(0);
});
