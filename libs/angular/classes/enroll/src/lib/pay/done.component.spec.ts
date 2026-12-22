import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UsageCountService } from '@sol/angular/usage-counts';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { of, throwError } from 'rxjs';
import { EnrollStore } from '../enroll.store';
import { DoneComponent } from './done.component';

describe('DoneComponent', () => {
    const countEvent = jest.fn();
    const call = jest.fn();

    const setUp = async () => {
        TestBed.configureTestingModule({
            imports: [DoneComponent],
            providers: [
                provideRouter([]),
                { provide: UsageCountService, useValue: { countEvent } },
                { provide: FirebaseFunctionsService, useValue: { call } },
                {
                    provide: EnrollStore,
                    useValue: {
                        enrolled: signal({
                            total: 0,
                            email: 'robin@test.com',
                            children: [{ firstName: 'Fern', classes: [] }],
                        }),
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(DoneComponent);
        fixture.detectChanges();
        const page: HTMLElement = fixture.nativeElement;
        const click = async (text: string) => {
            [...page.querySelectorAll('button')]
                .find((button) => button.textContent?.trim() === text)!
                .click();
            await fixture.whenStable();
            fixture.detectChanges();
        };
        const box = () => page.querySelector('textarea');
        const type = (text: string) => {
            box()!.value = text;
            box()!.dispatchEvent(new Event('input'));
            fixture.detectChanges();
        };
        return { fixture, page, click, box, type };
    };
    const hidePage = (state: DocumentVisibilityState) => {
        jest.spyOn(document, 'visibilityState', 'get').mockReturnValue(state);
        document.dispatchEvent(new Event('visibilitychange'));
    };

    beforeEach(() => {
        window.scrollTo = jest.fn();
        jest.clearAllMocks();
        call.mockReturnValue(of({ isSent: true }));
    });
    afterEach(() => jest.restoreAllMocks());

    it('counts only the last score, once they leave', async () => {
        const { fixture, click } = await setUp();
        await click('2');
        await click('6');
        expect(countEvent).not.toHaveBeenCalled();
        fixture.destroy();
        expect(countEvent.mock.calls).toEqual([['enroll-ease-6']]);
    });

    it('counts once when the page is hidden first, as phones do', async () => {
        const { fixture, click } = await setUp();
        await click('5');
        hidePage('visible');
        expect(countEvent).not.toHaveBeenCalled();
        hidePage('hidden');
        hidePage('hidden');
        fixture.destroy();
        expect(countEvent.mock.calls).toEqual([['enroll-ease-5']]);
    });

    it('counts nothing without a score', async () => {
        const { fixture } = await setUp();
        hidePage('hidden');
        fixture.destroy();
        expect(countEvent).not.toHaveBeenCalled();
    });

    it('asks what was hard only after a low score', async () => {
        const { click, box } = await setUp();
        expect(box()).toBeNull();
        await click('4');
        expect(box()).not.toBeNull();
        await click('5');
        expect(box()).toBeNull();
    });

    it('sends the comment to staff, and never to the usage counts', async () => {
        const { fixture, page, click, type } = await setUp();
        await click('3');
        type('  The sign-in link was slow ');
        await click('Send');
        expect(call).toHaveBeenCalledWith('sendEnrollmentComment', {
            score: 3,
            comment: 'The sign-in link was slow',
        });
        expect(page.textContent).toContain('Thank you for telling us');
        fixture.destroy();
        expect(countEvent.mock.calls).toEqual([['enroll-ease-3']]);
    });

    it('keeps the words, and says they are still enrolled, when it fails', async () => {
        call.mockReturnValue(throwError(() => new Error('offline')));
        const { page, click, box, type } = await setUp();
        await click('1');
        type('Too long');
        await click('Send');
        expect(page.querySelector('[role=alert]')?.textContent).toContain(
            "you're still enrolled"
        );
        expect(box()?.value).toBe('Too long');
    });
});
