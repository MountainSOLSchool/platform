import { TestBed } from '@angular/core/testing';
import { Dialog } from '@angular/cdk/dialog';
import { ClassListService } from '@sol/angular/classes/list';
import { ClassesSemesterListService } from '@sol/angular/classes/semester-list';
import { of, Subject } from 'rxjs';
import { ClassRosterService } from '../../services/class-roster.service';
import { CopyClassEmailsService } from '../../services/copy-class-emails.service';
import { ClassPrintoutsComponent } from './class-printouts.component';

describe('ClassPrintoutsComponent', () => {
    it('asks for classes only once it knows which semester', async () => {
        const semesters = new Subject<Array<{ id: string; name: string }>>();
        const getClassesBySemesterIds = jest.fn(([id]: Array<string>) =>
            of({ [id]: { classes: [], groups: [] } })
        );
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: ClassesSemesterListService,
                    useValue: {
                        getAllSemestersWithCurrentFirst: () => semesters,
                    },
                },
                {
                    provide: ClassListService,
                    useValue: { getClassesBySemesterIds },
                },
                { provide: ClassRosterService, useValue: {} },
                { provide: CopyClassEmailsService, useValue: {} },
                { provide: Dialog, useValue: {} },
            ],
        }).overrideComponent(ClassPrintoutsComponent, {
            set: { template: '', imports: [] },
        });
        const fixture = TestBed.createComponent(ClassPrintoutsComponent);
        fixture.detectChanges();
        TestBed.tick();

        expect(getClassesBySemesterIds).not.toHaveBeenCalled();

        semesters.next([{ id: 'winter', name: 'Winter 2027' }]);
        semesters.complete();
        // The class request starts on the pass after the semester list arrives.
        await fixture.whenStable();
        TestBed.tick();
        await fixture.whenStable();

        expect(getClassesBySemesterIds.mock.calls).toEqual([[['winter']]]);
        expect(fixture.componentInstance.classRows.value()).toEqual([]);
    });
});
