import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RequestState } from '@sol/angular/request';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { TeacherAnswerRequest } from '@sol/ts/firebase/api-types';
import { of } from 'rxjs';
import { TeacherAnswerComponent } from './teacher-answer.component';

describe('TeacherAnswerComponent', () => {
    let fixture: ComponentFixture<TeacherAnswerComponent>;
    let isOnline: boolean;
    let sent: Array<TeacherAnswerRequest['answer']>;

    const call = (name: string, request?: TeacherAnswerRequest) => {
        if (name === 'fullUnitsAndPaths') {
            const fire = { id: 'fire', name: 'Fire', prereqUnitIds: [] };
            return of({ paths: [], units: { fire } });
        }
        if (request?.answer) {
            if (!isOnline) return of(RequestState.Error);
            sent.push(request.answer);
        }
        return of({
            firstName: 'Ash',
            semesterId: 'spring2027',
            units: [
                { unitId: 'fire', helps: 3, close: 1 },
                { unitId: 'deleted', helps: 1, close: 0 },
            ],
        });
    };
    const settle = async () => {
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };
    const el = () => fixture.nativeElement as HTMLElement;
    const press = async (words: string) => {
        [...el().querySelectorAll('button')]
            .find(({ textContent }) => textContent?.trim() === words)
            ?.click();
        await settle();
    };

    beforeEach(async () => {
        isOnline = true;
        sent = [];
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        paramMap: of(convertToParamMap({ linkId: 'link' })),
                    },
                },
            ],
        });
        fixture = TestBed.createComponent(TeacherAnswerComponent);
        await settle();
    });

    it('asks about each unit that still exists, and says why', () => {
        expect(el().querySelector('h1')?.textContent).toContain('spring 2027');
        expect(el().querySelectorAll('li')).toHaveLength(1);
        expect(el().querySelector('li')?.textContent).toContain(
            'It helps 3 students, and 1 of them is close to graduating.'
        );
    });

    it('keeps the answers when they fail to send, and sends them again', async () => {
        await press('Yes');
        await press('Thu');
        isOnline = false;
        await press('Send my answers');
        expect(el().querySelector('[role=alert]')?.textContent).toContain(
            "didn't send"
        );
        isOnline = true;
        await press('Send my answers');
        expect(sent).toEqual([
            { replies: { fire: 'yes' }, days: ['Thu'], idea: '' },
        ]);
        expect(el().querySelector('[role=alert]')).toBeNull();
        expect(el().textContent).toContain('Thank you!');

        // Changing something after sending lets them send again.
        await press('No');
        await press('Send my answers');
        expect(sent[1]?.replies).toEqual({ fire: 'no' });
    });
});
