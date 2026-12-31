import { type ComponentFixture, TestBed } from '@angular/core/testing';
import type { LearningVideo } from '../../model';
import { LearningVideoComponent } from './learning-video.component';

const video: LearningVideo = {
    youtubeId: 'GK-Iwlkq2bY',
    title: 'The Last Dragons',
    by: 'Freshwaters Illustrated',
    seconds: 605,
};

function show(
    shown: LearningVideo = video
): ComponentFixture<LearningVideoComponent> {
    const fixture = TestBed.createComponent(LearningVideoComponent);
    fixture.componentRef.setInput('video', shown);
    fixture.detectChanges();
    return fixture;
}

const page = (fixture: ComponentFixture<unknown>): HTMLElement =>
    fixture.nativeElement;

function press(fixture: ComponentFixture<unknown>): HTMLIFrameElement | null {
    page(fixture).querySelector('button')?.click();
    fixture.detectChanges();
    return page(fixture).querySelector('iframe');
}

it('has nothing from YouTube until play is pressed', () => {
    const fixture = show();
    expect(page(fixture).querySelector('iframe, img')).toBeNull();
    expect(page(fixture).textContent).toContain('The Last Dragons');
    expect(page(fixture).textContent).toContain('10:05');
});

it('plays inside the page', () => {
    const player = press(show());
    expect(player?.src).toBe(
        'https://www.youtube-nocookie.com/embed/GK-Iwlkq2bY?autoplay=1&playsinline=1&rel=0&modestbranding=1'
    );
    expect(player?.title).toBe('The Last Dragons');
    expect(player?.getAttribute('referrerpolicy')).toBe(
        'strict-origin-when-cross-origin'
    );
});

it('plays one at a time', () => {
    const first = show();
    const second = show();
    press(first);
    expect(press(second)).not.toBeNull();
    first.detectChanges();
    expect(page(first).querySelector('iframe')).toBeNull();
});

it('refuses anything that is not a plain video id', () => {
    const fixture = show({ ...video, youtubeId: '../evil?x=11' });
    expect(page(fixture).querySelector('button, a')).toBeNull();
});

it('says so when offline, and keeps the link', () => {
    const online = jest
        .spyOn(navigator, 'onLine', 'get')
        .mockReturnValue(false);
    const fixture = show();
    expect(press(fixture)).toBeNull();
    expect(page(fixture).textContent).toContain('You’re offline');
    expect(page(fixture).querySelector('a')?.href).toContain('GK-Iwlkq2bY');
    online.mockRestore();
    expect(press(fixture)).not.toBeNull();
});
