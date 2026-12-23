import { DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { of } from 'rxjs';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { ActiveSemesterDialogComponent } from './active-semester-dialog.component';

it('offers every semester but the main one as an extra, as that changes', async () => {
    TestBed.configureTestingModule({
        providers: [
            { provide: DialogRef, useValue: { close: jest.fn() } },
            { provide: FirebaseFunctionsService, useValue: {} },
            {
                provide: ClassesSemesterListService,
                useValue: {
                    getSemesterConfigDataDirect: () =>
                        of({
                            activeSemesterId: 'fall2026',
                            otherEnrollableSemesterIds: [],
                            semesters: ['fall2026', 'spring2027'].map((id) => ({
                                id,
                                name: id,
                                archived: false,
                            })),
                        }),
                },
            },
        ],
    });
    const fixture = TestBed.createComponent(ActiveSemesterDialogComponent);
    await fixture.whenStable();
    const extras = () =>
        [
            ...fixture.nativeElement.querySelectorAll(
                '.checkbox-list mat-checkbox'
            ),
        ].map((box: HTMLElement) => box.textContent?.trim());
    expect(extras()).toEqual(['spring2027']);

    fixture.componentInstance.activeSemesterId.set('spring2027');
    await fixture.whenStable();
    expect(extras()).toEqual(['fall2026']);
});
