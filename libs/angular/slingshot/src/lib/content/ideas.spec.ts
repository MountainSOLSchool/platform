import { IDEAS } from './ideas';

it.each(IDEAS)('has a video and questions for “$name”', ({ videos, look }) => {
    expect(videos.length).toBeGreaterThan(0);
    expect(look.length).toBeGreaterThan(0);
});
