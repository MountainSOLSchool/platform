import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { CAPTION_AREA, DEFAULT_CAPTION_STYLE } from '../content/caption-fonts';
import type { CaptionStyle, Project } from '../model';
import { testProject } from '../movie/testing';
import { Notices } from '../state/notices';
import { SlingshotStore } from '../state/slingshot-store';
import { captionMoments, CaptionsComponent } from './captions.component';
import { placeCaption } from './parts/caption-preview.component';

const project = signal<Project>(testProject([]));

jest.mock('../state/route-state', () => ({
    injectProject: () => project,
}));
jest.mock('../state/slingshot-store', () => ({
    SlingshotStore: class {},
}));
jest.mock('./parts/line-up.component', () => {
    const { Component, input } = jest.requireActual('@angular/core');
    class LineUpComponent {
        project = input();
    }
    Component({ selector: 'sol-line-up', template: '', inputs: ['project'] })(
        LineUpComponent
    );
    return { LineUpComponent };
});
jest.mock('../movie/draw', () => ({
    captionBox: jest.fn(),
    drawFrame: jest.fn(),
    loadCaptionFont: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('../movie/still', () => ({
    closeStill: jest.fn(),
    openStill: jest.fn().mockResolvedValue(undefined),
}));

const store = {
    showCaptions: (_: string, captions: boolean) =>
        project.update((before) => ({ ...before, captions })),
    styleCaptions: (_: string, captionStyle: CaptionStyle) =>
        project.update((before) => ({ ...before, captionStyle })),
};

function open(changes: Partial<Project> = {}) {
    project.set({
        ...testProject([{ say: 'One two. Three four.' }, { say: 'Five six.' }]),
        ...changes,
    });
    TestBed.configureTestingModule({
        providers: [
            provideRouter([]),
            Notices,
            { provide: SlingshotStore, useValue: store },
        ],
    });
    const fixture = TestBed.createComponent(CaptionsComponent);
    fixture.detectChanges();
    const page: HTMLElement = fixture.nativeElement;
    const press = (words: string) => {
        const button = Array.from(page.querySelectorAll('button')).find(
            ({ textContent }) => textContent?.trim() === words
        );
        if (!button) throw new Error(`No button “${words}”`);
        button.click();
        fixture.detectChanges();
    };
    const slider = () => {
        const found = page.querySelector<HTMLInputElement>('[type=range]');
        if (!found) throw new Error('No slider');
        return found;
    };
    const slide = (value: number) => {
        slider().value = `${value}`;
        slider().dispatchEvent(new Event('input'));
        slider().dispatchEvent(new Event('change'));
        fixture.detectChanges();
    };
    return { page, press, slider, slide };
}

it('saves the font and the place, and can go back to the standard look', () => {
    const { page, press } = open();
    expect(page.textContent).not.toContain('Go back to the standard look');
    press('Marker');
    press('Top');
    expect(project().captionStyle).toEqual({
        ...DEFAULT_CAPTION_STYLE,
        font: 'marker',
        y: 0.2,
    });
    press('Go back to the standard look');
    expect(project().captionStyle).toEqual(DEFAULT_CAPTION_STYLE);
});

it('settles on straight under a finger, but not with the keys', () => {
    const { slider, slide } = open();
    slider().dispatchEvent(new Event('pointerdown'));
    slide(2);
    expect(project().captionStyle?.tilt).toBe(0);
    expect(slider().getAttribute('aria-valuetext')).toBe('Straight');
    slider().dispatchEvent(new Event('pointerup'));
    slide(-1);
    expect(project().captionStyle?.tilt).toBe(-1);
    expect(slider().getAttribute('aria-valuetext')).toBe(
        '1 degree to the left'
    );
});

it('hides the choices while captions are off', () => {
    const { page } = open({ captions: false });
    expect(page.querySelector('sol-caption-preview')).toBeNull();
    expect(page.querySelector('[type=range]')).toBeNull();
});

it('finds the middle of every caption in the whole video', () => {
    const moments = captionMoments(
        testProject([{ say: 'One two. Three four.' }, {}, { say: 'Five six.' }])
    );
    expect(moments).toHaveLength(3);
    expect(moments[0]).toBeLessThan(moments[1]);
    expect(moments[2]).toBe(25);
});

it('keeps a moved caption in its area and pulls it to the center', () => {
    expect(placeCaption(-3, 9)).toEqual({
        x: CAPTION_AREA.left,
        y: CAPTION_AREA.bottom,
    });
    expect(placeCaption(0.52, 0.4, 0.035).x).toBe(0.5);
    expect(placeCaption(0.56, 0.4, 0.035).x).toBe(0.56);
});
