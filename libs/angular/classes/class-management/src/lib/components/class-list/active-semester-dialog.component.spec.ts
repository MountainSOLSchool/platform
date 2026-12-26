import { DialogRef } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { EMPTY, of } from 'rxjs';
import { ActiveSemesterDialogComponent } from './active-semester-dialog.component';

describe('ActiveSemesterDialogComponent', () => {
    const call = jest.fn();

    /** Fall is the main semester, and spring and summer are extras. */
    async function open() {
        call.mockReset().mockReturnValue(EMPTY);
        TestBed.configureTestingModule({
            providers: [
                { provide: DialogRef, useValue: { close: jest.fn() } },
                { provide: FirebaseFunctionsService, useValue: { call } },
                {
                    provide: ClassesSemesterListService,
                    useValue: {
                        getSemesterConfigDataDirect: () =>
                            of({
                                activeSemesterId: 'fall',
                                otherEnrollableSemesterIds: [
                                    'spring',
                                    'summer',
                                ],
                                semesters: [
                                    'fall',
                                    'winter',
                                    'spring',
                                    'summer',
                                ].map((id) => ({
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
        const settle = async () => {
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        await settle();
        const page: HTMLElement = fixture.nativeElement;
        return {
            /** Ticked ones have a star. */
            extras: () =>
                [
                    ...page.querySelectorAll<HTMLElement>(
                        '.checkbox-list mat-checkbox'
                    ),
                ].map(
                    (box) =>
                        `${box.textContent?.trim()}${box.querySelector('input')?.checked ? '*' : ''}`
                ),
            pickMain: async (semester: string) => {
                page.querySelector<HTMLElement>(
                    '.mat-mdc-select-trigger'
                )?.click();
                await settle();
                [...document.querySelectorAll<HTMLElement>('mat-option')]
                    .find((option) => option.textContent?.trim() === semester)
                    ?.click();
                await settle();
            },
            save: () => {
                [...page.querySelectorAll('button')]
                    .find((button) => button.textContent?.includes('Save'))
                    ?.click();
                return call.mock.calls.at(-1);
            },
        };
    }

    it('offers every semester but the main one as an extra', async () => {
        const { extras, pickMain, save } = await open();
        expect(extras()).toEqual(['winter', 'spring*', 'summer*']);

        await pickMain('winter');
        expect(extras()).toEqual(['fall', 'spring*', 'summer*']);
        expect(save()).toEqual([
            'updateActiveSemesterConfig',
            {
                activeSemesterId: 'winter',
                otherEnrollableSemesterIds: ['spring', 'summer'],
            },
        ]);
    });

    it('stops an extra being one once it is the main semester', async () => {
        const { extras, pickMain, save } = await open();
        await pickMain('spring');
        expect(extras()).toEqual(['fall', 'winter', 'summer*']);

        await pickMain('winter');
        expect(extras()).toEqual(['fall', 'spring', 'summer*']);
        expect(save()).toEqual([
            'updateActiveSemesterConfig',
            {
                activeSemesterId: 'winter',
                otherEnrollableSemesterIds: ['summer'],
            },
        ]);
    });
});
