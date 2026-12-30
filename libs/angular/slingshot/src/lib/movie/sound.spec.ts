import type * as Sound from './sound';

class FakeContext {
    state = 'running';
    resume = jest.fn().mockResolvedValue(undefined);
    close = jest.fn().mockResolvedValue(undefined);
}

function hidePage(isHidden: boolean): void {
    Object.defineProperty(document, 'hidden', {
        configurable: true,
        value: isHidden,
    });
    document.dispatchEvent(new Event('visibilitychange'));
}

describe('wakeSpeaker', () => {
    let sound: typeof Sound;

    beforeEach(() => {
        Object.assign(globalThis, { AudioContext: FakeContext });
        jest.isolateModules(() => (sound = require('./sound')));
    });

    it('keeps one speaker while the page stays open', () => {
        expect(sound.wakeSpeaker()).toBe(sound.wakeSpeaker());
    });

    it('starts a new one after another app was in front', () => {
        const before = sound.wakeSpeaker();
        hidePage(true);
        hidePage(false);
        const after = sound.wakeSpeaker();
        expect(after).not.toBe(before);
        expect(before.close).toHaveBeenCalled();
        expect(sound.wakeSpeaker()).toBe(after);
    });

    it('starts a new one after a phone call cut it off', () => {
        const before = sound.wakeSpeaker();
        Object.assign(before, { state: 'interrupted' });
        expect(sound.wakeSpeaker()).not.toBe(before);
    });
});
