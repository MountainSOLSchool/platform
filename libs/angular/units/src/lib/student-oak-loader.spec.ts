import { TestBed } from '@angular/core/testing';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { firstValueFrom, of } from 'rxjs';
import { StudentOakLoader } from './student-oak-loader';

describe('StudentOakLoader', () => {
    const answers: Record<string, unknown> = {
        getStudentCompletedUnits: { student: { name: 'Robin' } },
        fullUnitsAndPaths: { paths: [], units: {} },
        semestersAvailableToEnroll: { semesters: [] },
        classesBySemester: {},
    };
    const call = jest.fn((name: string) =>
        of(RequestState.Loading, answers[name])
    );
    const timesAsked = (name: string) =>
        call.mock.calls.filter(([asked]) => asked === name).length;

    beforeEach(() => {
        call.mockClear();
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
    });

    it('asks for the units once for several children', async () => {
        const loader = TestBed.inject(StudentOakLoader);
        await firstValueFrom(loader.load('one'));
        await firstValueFrom(loader.load('two'));
        expect(timesAsked('getStudentCompletedUnits')).toBe(2);
        expect(timesAsked('fullUnitsAndPaths')).toBe(1);
        expect(timesAsked('classesBySemester')).toBe(1);
    });

    it('asks again after a failure', async () => {
        const loader = TestBed.inject(StudentOakLoader);
        call.mockImplementation((name) =>
            of(
                name === 'fullUnitsAndPaths'
                    ? RequestState.Error
                    : answers[name]
            )
        );
        await expect(firstValueFrom(loader.load('one'))).rejects.toBeDefined();
        call.mockImplementation((name) => of(answers[name]));
        expect((await firstValueFrom(loader.load('one'))).name).toBe('Robin');
    });
});
