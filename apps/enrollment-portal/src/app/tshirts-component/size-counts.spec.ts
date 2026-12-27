import { countSizes } from './size-counts';

describe('countSizes', () => {
    it('counts every size, 2XL included', () => {
        expect(
            countSizes([{ size: '2XL' }, { size: 'S' }, { size: 'S' }])
        ).toEqual([
            { size: 'XS', count: 0 },
            { size: 'S', count: 2 },
            { size: 'M', count: 0 },
            { size: 'L', count: 0 },
            { size: 'XL', count: 0 },
            { size: '2XL', count: 1 },
        ]);
    });

    it('counts students without a size, or with one we no longer offer', () => {
        const counts = countSizes([
            { size: '' },
            { size: ' ' },
            { size: null },
            {},
            { size: 'YM' },
        ]);
        expect(counts).toContainEqual({ size: 'No size', count: 4 });
        expect(counts).toContainEqual({ size: 'YM', count: 1 });
    });
});
