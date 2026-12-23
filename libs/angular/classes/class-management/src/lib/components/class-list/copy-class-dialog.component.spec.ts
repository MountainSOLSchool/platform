import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { of } from 'rxjs';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { CopyClassDialogComponent } from './copy-class-dialog.component';

it('copies only while the class has a name', async () => {
    TestBed.configureTestingModule({
        providers: [
            { provide: DialogRef, useValue: { close: jest.fn() } },
            { provide: FirebaseFunctionsService, useValue: {} },
            {
                provide: ClassesSemesterListService,
                useValue: {
                    getAllSemestersWithCurrentFirst: () =>
                        of([{ id: 'fall2026', name: 'Fall 2026' }]),
                },
            },
            {
                provide: DIALOG_DATA,
                useValue: {
                    classId: 'creek',
                    className: 'Creek Walk',
                    currentSemesterId: 'fall2026',
                },
            },
        ],
    });
    const fixture = TestBed.createComponent(CopyClassDialogComponent);
    await fixture.whenStable();
    const page: HTMLElement = fixture.nativeElement;
    const name = page.querySelector('input') as HTMLInputElement;
    const isDisabled = () =>
        [...page.querySelectorAll('button')].at(-1)?.disabled;
    expect(name.value).toBe('Creek Walk (Copy)');
    expect(isDisabled()).toBe(false);

    name.value = ' ';
    name.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(isDisabled()).toBe(true);
});
