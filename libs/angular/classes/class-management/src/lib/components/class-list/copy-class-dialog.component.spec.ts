import { DIALOG_DATA, DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { EMPTY, of } from 'rxjs';
import { CopyClassDialogComponent } from './copy-class-dialog.component';

describe('CopyClassDialogComponent', () => {
    const call = jest.fn();

    async function open(currentSemesterId: string) {
        call.mockReset().mockReturnValue(EMPTY);
        TestBed.configureTestingModule({
            providers: [
                { provide: DialogRef, useValue: { close: jest.fn() } },
                { provide: FirebaseFunctionsService, useValue: { call } },
                {
                    provide: ClassesSemesterListService,
                    useValue: {
                        getAllSemestersWithCurrentFirst: () =>
                            of([
                                { id: 'fall2026', name: 'Fall 2026' },
                                { id: 'spring2027', name: 'Spring 2027' },
                            ]),
                    },
                },
                {
                    provide: DIALOG_DATA,
                    useValue: {
                        classId: 'creek',
                        className: 'Creek Walk',
                        currentSemesterId,
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(CopyClassDialogComponent);
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        await settle();
        const page: HTMLElement = fixture.nativeElement;
        const name = page.querySelector('input') as HTMLInputElement;
        return {
            name,
            copy: [...page.querySelectorAll('button')].at(
                -1
            ) as HTMLButtonElement,
            type: async (text: string) => {
                name.value = text;
                name.dispatchEvent(new Event('input'));
                await settle();
            },
            pick: async (semester: string) => {
                page.querySelector<HTMLElement>(
                    '.mat-mdc-select-trigger'
                )?.click();
                await settle();
                [...document.querySelectorAll<HTMLElement>('mat-option')]
                    .find((option) => option.textContent?.includes(semester))
                    ?.click();
                await settle();
            },
        };
    }

    it('can copy right away, under a name of its own', async () => {
        const { name, copy } = await open('fall2026');
        expect(name.value).toBe('Creek Walk (Copy)');
        expect(copy.disabled).toBe(false);
        copy.click();
        expect(call).toHaveBeenCalledWith('getClassForEdit', {
            semesterId: 'fall2026',
            classId: 'creek',
        });
    });

    it.each(['', '   '])('waits for a name when it is "%s"', async (text) => {
        const { copy, type } = await open('fall2026');
        await type(text);
        expect(copy.disabled).toBe(true);

        await type('Creek Walk 2');
        expect(copy.disabled).toBe(false);
    });

    it('waits for a semester', async () => {
        const { copy, pick } = await open('');
        expect(copy.disabled).toBe(true);

        await pick('Spring 2027');
        expect(copy.disabled).toBe(false);
    });
});
