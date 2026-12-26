import { between, shotOf, whereReading } from './oak-camera';

const view = { width: 400, height: 300 };

describe('oak camera', () => {
    it('fits a box and leaves room for the tags', () => {
        const shot = shotOf([0, 0, 200, 200], view, {
            ground: 5000,
            maxZoom: 4,
            spare: 100,
        });
        expect(shot).toEqual({ x: 100, y: 100, zoom: 1 });
    });

    it('stays above the ground', () => {
        const { y } = shotOf([0, 900, 400, 1200], view, {
            ground: 900,
            maxZoom: 1,
            spare: 0,
        });
        expect(y).toBe(920);
    });

    it('steps back on a long way and not on a short one', () => {
        const from = { x: 0, y: 0, zoom: 1 };
        expect(
            between(from, { x: 2000, y: 0, zoom: 1 }, 0.5, view, 5000).zoom
        ).toBeLessThan(0.6);
        expect(
            between(from, { x: 50, y: 0, zoom: 1 }, 0.5, view, 5000).zoom
        ).toBe(1);
    });

    it('waits for the next heading when stacked', () => {
        const window = { start: 300, end: 700, stacked: true };
        const at = (top: number) =>
            whereReading(
                [
                    { top: top - 800, height: 800 },
                    { top, height: 800 },
                ],
                window
            );
        expect(at(690).t).toBeLessThan(0.05);
        expect(at(340)).toEqual({ from: 1, to: 1, t: 0 });
    });

    it('follows the middle of the words when side by side', () => {
        const place = whereReading(
            [
                { top: -400, height: 800 },
                { top: 400, height: 800 },
            ],
            { start: 0, end: 800, stacked: false }
        );
        expect(place.from).toBe(0);
        expect(place.t).toBeCloseTo(0.5);
    });
});
