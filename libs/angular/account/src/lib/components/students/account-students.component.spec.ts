import {
    DeferBlockBehavior,
    DeferBlockState,
    TestBed,
} from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { of } from 'rxjs';
import { AccountStudentsComponent } from './account-students.component';

beforeAll(() => {
    URL.createObjectURL = jest.fn(() => 'blob:oak');
    URL.revokeObjectURL = jest.fn();
});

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
            deferBlockBehavior: DeferBlockBehavior.Manual,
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

    it.each([
        ['its units', DeferBlockState.Complete],
        ['its code', DeferBlockState.Error],
    ])(
        'still says how many units there are when the oak cannot load %s',
        async (_, state) => {
            TestBed.configureTestingModule({
                deferBlockBehavior: DeferBlockBehavior.Manual,
                providers: [
                    provideRouter([]),
                    {
                        provide: FirebaseFunctionsService,
                        useValue: {
                            call: (name: string) =>
                                of(
                                    name === 'myEnrolledStudents'
                                        ? {
                                              students: [
                                                  {
                                                      id: 'real-id',
                                                      name: 'Robin',
                                                      unitLinkId: 'link',
                                                      completedUnitsCount: 1,
                                                  },
                                              ],
                                          }
                                        : RequestState.Error
                                ),
                        },
                    },
                ],
            });
            const fixture = TestBed.createComponent(AccountStudentsComponent);
            fixture.detectChanges();
            await fixture.whenStable();
            const [oak] = await fixture.getDeferBlocks();
            await oak.render(state);
            await fixture.whenStable();
            fixture.detectChanges();
            expect(fixture.nativeElement.textContent).toContain(
                '1 unit learned'
            );
            expect(fixture.nativeElement.querySelector('img')).toBeNull();
        }
    );
});
