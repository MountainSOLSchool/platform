import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { CutId, Project, SceneEffect } from '../model';
import { testClip, testProject } from '../movie/testing';
import { Notices } from '../state/notices';
import { SlingshotStore } from '../state/slingshot-store';
import { EffectsComponent } from './effects.component';

const project = signal<Project>(testProject([]));
const played: string[] = [];

jest.mock('../state/route-state', () => ({
    injectProject: () => project,
}));
jest.mock('../state/slingshot-store', () => ({ SlingshotStore: class {} }));
jest.mock('../movie', () => ({
    Player: class {
        ready = Promise.resolve();
        missingSound = [];
        time = 0;
        play = () => played.push('play');
        seek = (t: number) => played.push(`seek ${t.toFixed(1)}`);
        stop = jest.fn();
        restyle = jest.fn();
        destroy = jest.fn();
    },
}));

const changeScene = (index: number, changes: object) =>
    project.update((before) => ({
        ...before,
        scenes: before.scenes.map((scene, k) =>
            k === index ? { ...scene, ...changes } : scene
        ),
    }));
const store = {
    saveNow: jest.fn(),
    setEffect: (_: string, index: number, effect?: SceneEffect) =>
        changeScene(index, { effect }),
    setCut: (_: string, index: number, cut?: CutId) =>
        changeScene(index, { cut }),
    muteEffects: (_: string, isEffectMuted: boolean) =>
        project.update((before) => ({ ...before, isEffectMuted })),
};

function open() {
    played.length = 0;
    project.set(testProject([{ clip: testClip() }, { name: 'Next' }]));
    TestBed.configureTestingModule({
        providers: [
            provideRouter([]),
            Notices,
            { provide: SlingshotStore, useValue: store },
        ],
    });
    const fixture = TestBed.createComponent(EffectsComponent);
    fixture.autoDetectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const press = (words: string) => {
        const button = Array.from(page.querySelectorAll('button')).find(
            ({ textContent }) => textContent?.trim().startsWith(words)
        );
        if (!button) throw new Error(`No button “${words}”`);
        button.click();
        fixture.detectChanges();
    };
    return { page, press, fixture };
}

it('adds an effect, plays it at once, and takes it out again', () => {
    const { page, press } = open();
    press('Googly eyes');
    expect(project().scenes[0].effect?.id).toBe('eyes');
    expect(played).toEqual(['play', 'seek 0.0']);
    expect(page.querySelectorAll('sol-effect-places button')).toHaveLength(0);
    press('No effect');
    expect(project().scenes[0].effect).toBeUndefined();
});

it('moves an eye with the arrow keys once it rests', () => {
    const { page, press } = open();
    press('Googly eyes');
    press('Stop');
    const eye = page.querySelector('sol-effect-places button');
    eye?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    expect(project().scenes[0].effect?.points[0].x).toBeCloseTo(0.4);
});

it('plays a change from just before the scene ends', () => {
    const { press } = open();
    press('Paper rip');
    expect(project().scenes[0].cut).toBe('rip');
    expect(played).toEqual(['play', 'seek 9.0']);
});

it('has no change after the last scene, nor an effect without a clip', () => {
    const { page, press } = open();
    press('2. Next');
    expect(page.textContent).toContain('This scene has no clip yet');
    expect(page.textContent).not.toContain('Straight cut');
});
