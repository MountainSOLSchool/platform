import { testProject } from './testing';
import { sceneAt, sceneStart, totalSeconds } from './time';

describe('time', () => {
    const project = testProject([{ seconds: 6 }, { seconds: 10 }]);

    it('counts the card', () => {
        expect(totalSeconds(project)).toBe(19);
        expect(totalSeconds(testProject([]))).toBe(3);
    });

    it('finds the scene, which owns its first moment but not its last', () => {
        expect(sceneAt(project, 0)).toEqual({
            index: 0,
            localTime: 0,
            start: 0,
        });
        expect(sceneAt(project, 6)).toEqual({
            index: 1,
            localTime: 0,
            start: 6,
        });
        expect(sceneAt(project, 15.5).localTime).toBe(9.5);
    });

    it('gives -1 on the card', () => {
        expect(sceneAt(project, 17)).toEqual({
            index: -1,
            localTime: 1,
            start: 16,
        });
    });

    it('knows where a scene starts', () => {
        expect(sceneStart(project, 0)).toBe(0);
        expect(sceneStart(project, 1)).toBe(6);
    });
});
