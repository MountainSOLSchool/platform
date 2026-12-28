import { TestBed } from '@angular/core/testing';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import { of } from 'rxjs';
import { ClassFormData, ClassFormService } from './class-form.service';

describe('ClassFormService', () => {
    it.each([true, false])('creates a class with pause %s', (isPaused) => {
        const createClass = jest
            .fn()
            .mockReturnValue(of({ success: true, classId: 'creek' }));
        TestBed.configureTestingModule({
            providers: [
                { provide: MountainSolApiService, useValue: { createClass } },
            ],
        });
        TestBed.inject(ClassFormService)
            .createClass({ pausedForEnrollment: isPaused } as ClassFormData)
            .subscribe();
        expect(createClass).toHaveBeenCalledWith(
            expect.objectContaining({ pausedForEnrollment: isPaused })
        );
    });
});
