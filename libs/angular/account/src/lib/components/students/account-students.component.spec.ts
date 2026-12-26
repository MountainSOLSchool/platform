import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { of } from 'rxjs';
import { AccountStudentsComponent } from './account-students.component';

describe('AccountStudentsComponent', () => {
    it('opens a child’s learning path inside the portal, by its private link', async () => {
        const students = [
            {
                id: 'real-id',
                name: 'Robin',
                unitLinkId: 'private-link',
                completedUnitsCount: 2,
            },
        ];
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                {
                    provide: FirebaseFunctionsService,
                    useValue: { call: () => of({ students }) },
                },
            ],
        });
        const fixture = TestBed.createComponent(AccountStudentsComponent);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        const link = (fixture.nativeElement as HTMLElement).querySelector('a');
        expect(link?.getAttribute('href')).toBe('/students/private-link/units');
        expect(link?.getAttribute('aria-label')).toBe('Robin’s learning path');
    });
});
