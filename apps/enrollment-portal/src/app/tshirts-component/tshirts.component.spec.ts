import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { TshirtsComponent } from './tshirts.component';

describe('TshirtsComponent', () => {
    it('lists who needs a size when its count is clicked', () => {
        TestBed.configureTestingModule({
            imports: [TshirtsComponent],
            providers: [
                {
                    provide: ClassesSemesterListService,
                    useValue: {
                        getAllSemestersWithCurrentFirst: () =>
                            of([{ id: 'fall', name: 'Fall 2026' }]),
                    },
                },
                {
                    provide: FirebaseFunctionsService,
                    useValue: {
                        call: () =>
                            of({
                                list: [
                                    {
                                        firstName: 'Wren',
                                        lastName: 'Alder',
                                        size: 'S',
                                    },
                                    {
                                        firstName: 'Fern',
                                        lastName: 'Alder',
                                        size: '',
                                    },
                                ],
                            }),
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(TshirtsComponent);
        fixture.detectChanges();
        const page: HTMLElement = fixture.nativeElement;
        const students = () =>
            [...page.querySelectorAll('tbody tr')].map((row) =>
                row.querySelectorAll('td')[1].textContent?.trim()
            );
        expect(students()).toEqual(['Fern', 'Wren']);
        [...page.querySelectorAll<HTMLElement>('sol-total-chips button')]
            .find((chip) => chip.textContent?.includes('No size'))
            ?.click();
        fixture.detectChanges();
        expect(students()).toEqual(['Fern']);
    });
});
