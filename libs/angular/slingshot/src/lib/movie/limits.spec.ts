import { MAX_FILE_BYTES } from '../model';
import { CannotMakeVideoError } from './errors';
import { checkLength, checkSize, frameCount, soundSeconds } from './limits';
import { testProject } from './testing';

describe('limits', () => {
    const longest = testProject([{ seconds: 57 }]);

    it('allows exactly a minute with the card, and no more', () => {
        expect(() => checkLength(longest)).not.toThrow();
        expect(() => checkLength(testProject([{ seconds: 57.5 }]))).toThrow(
            CannotMakeVideoError
        );
    });

    it('never makes more pictures or sound than fit in the minute', () => {
        expect(frameCount(longest)).toBe(1800);
        expect(soundSeconds(longest)).toBeLessThan(60 - 1024 / 48000);
    });

    it('stops a file over the limit', () => {
        expect(() => checkSize(MAX_FILE_BYTES)).not.toThrow();
        expect(() => checkSize(MAX_FILE_BYTES + 1)).toThrow(
            CannotMakeVideoError
        );
    });
});
