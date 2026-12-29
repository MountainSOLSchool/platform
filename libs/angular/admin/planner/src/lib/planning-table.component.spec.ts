import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { PlanningTableComponent } from './planning-table.component';

const journey = (name: string, path: string, count: number) => ({
    studentId: name,
    name,
    path,
    needs: Array.from({ length: count }, (_, i) => ({
        title: `Unit ${i}`,
        unitIds: [`${i}`],
    })),
});

describe('PlanningTableComponent', () => {
    let fixture: ComponentFixture<PlanningTableComponent>;
    const tiles = () =>
        [
            ...(fixture.nativeElement as HTMLElement).querySelectorAll(
                '.tiles li'
            ),
        ].map(({ textContent }) =>
            (textContent ?? '').replace(/\s+/g, ' ').trim()
        );

    it('shows students with further to go once, on their nearest path', () => {
        fixture = TestBed.createComponent(PlanningTableComponent);
        const inputs = {
            classes: [],
            title: '',
            journeys: [
                journey('Ash', 'Ranger', 9),
                journey('Ash', 'Scout', 6),
                journey('Fern', 'Ranger', 8),
                journey('Fern', 'Scout', 2),
            ],
            taught: new Set(['0', '1']),
            showsNames: true,
            might: 'might',
        };
        Object.entries(inputs).forEach(([name, value]) =>
            fixture.componentRef.setInput(name, value)
        );
        fixture.detectChanges();
        expect(tiles()).toHaveLength(1);
        expect(tiles()[0]).toMatch(/^Fern ?Scout.*Might graduate$/);

        const button = (
            fixture.nativeElement as HTMLElement
        ).querySelector<HTMLElement>('button');
        expect(button?.textContent).toMatch(/Show 1 more\s+student with/);
        button?.click();
        fixture.detectChanges();
        expect(tiles()).toHaveLength(2);
        expect(tiles()[1]).toMatch(/^Ash ?Scout.*2 of 6 units covered$/);
    });
});
