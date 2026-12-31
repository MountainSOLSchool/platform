import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { exampleProject } from '../../state/project';
import { ClipPictures } from '../../state/clip-pictures';
import { ScrubBarComponent } from './scrub-bar.component';

describe('ScrubBarComponent', () => {
    const project = exampleProject();
    const [first, second] = project.scenes.map(({ seconds }) => seconds);
    const total = project.scenes.reduce((sum, s) => sum + s.seconds, 3);
    let fixture: ComponentFixture<ScrubBarComponent>;
    let went: number[];

    const element = () => fixture.nativeElement as HTMLElement;
    const strip = () => element().querySelector('.strip') as HTMLElement;
    const at = (time: number) => {
        fixture.componentRef.setInput('time', time);
        fixture.detectChanges();
    };
    const point = (type: string, time: number) => {
        const event = new MouseEvent(type, { clientX: (time / total) * 1000 });
        strip().dispatchEvent(Object.assign(event, { pointerId: 1 }));
    };
    const click = (label: string) =>
        element()
            .querySelector<HTMLElement>(`[aria-label="${label}"]`)
            ?.click();

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideRouter([]), ClipPictures],
        });
        fixture = TestBed.createComponent(ScrubBarComponent);
        fixture.componentRef.setInput('project', project);
        at(0);
        went = [];
        fixture.componentInstance.moved.subscribe((time) => went.push(time));
        strip().setPointerCapture = jest.fn();
        strip().getBoundingClientRect = () =>
            ({ left: 0, width: 1000 }) as DOMRect;
    });

    it('goes to the start of a tapped scene', () => {
        point('pointerdown', first + 2);
        point('pointerup', first + 2);
        expect(went).toEqual([first]);
    });

    it('follows a finger to any moment', () => {
        point('pointerdown', 1);
        point('pointermove', first + 2);
        point('pointerup', first + 2);
        expect(went).toHaveLength(1);
        expect(went[0]).toBeCloseTo(first + 2);
    });

    it('never goes past the ends', () => {
        point('pointerdown', 5);
        point('pointermove', -20);
        point('pointermove', total + 20);
        expect(went[0]).toBe(0);
        expect(went[1]).toBeLessThan(total);
    });

    it('steps from scene to scene', () => {
        at(first + 0.2);
        click('Next scene');
        click('Previous scene');
        at(first + 3);
        click('Previous scene');
        expect(went).toEqual([first + second, 0, first]);
    });

    it('works with a keyboard and says where it is', () => {
        at(first);
        for (const key of ['ArrowRight', 'Home', 'PageUp']) {
            strip().dispatchEvent(new KeyboardEvent('keydown', { key }));
        }
        expect(went).toEqual([first + 1, 0, first + second]);
        expect(strip().getAttribute('aria-valuetext')).toBe(
            `${project.scenes[1].name}, ${first} of ${total} seconds`
        );
    });
});
