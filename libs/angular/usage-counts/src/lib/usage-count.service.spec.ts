import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { USAGE_COUNT_URL, UsageCountService } from './usage-count.service';

@Component({ template: '' })
class BlankComponent {}

describe('UsageCountService', () => {
    const sendBeacon = jest.fn();

    const setup = (url: string) => {
        Object.defineProperty(window.navigator, 'sendBeacon', {
            configurable: true,
            value: sendBeacon,
        });
        TestBed.configureTestingModule({
            providers: [
                provideRouter([
                    {
                        path: 'classes',
                        children: [
                            { path: 'add/:id', component: BlankComponent },
                        ],
                    },
                    { path: 'admin', component: BlankComponent },
                ]),
                { provide: USAGE_COUNT_URL, useValue: url },
            ],
        });
        return TestBed.inject(UsageCountService);
    };

    const sent = () =>
        sendBeacon.mock.calls.map(([url]) => new URL(url).searchParams);

    beforeEach(() => sendBeacon.mockReset());

    it('counts a page by its route pattern, without ids or query', async () => {
        setup('https://count.test/count').countPages();
        await TestBed.inject(Router).navigateByUrl(
            '/classes/add/secret-id?email=a@b.test'
        );
        expect(sent().map((params) => params.get('p'))).toEqual([
            '/classes/add/:id',
        ]);
        expect(sendBeacon.mock.calls[0][0]).not.toMatch(/secret-id|a%40b/);
    });

    it('skips staff pages', async () => {
        setup('https://count.test/count').countPages();
        await TestBed.inject(Router).navigateByUrl('/admin');
        expect(sendBeacon).not.toHaveBeenCalled();
    });

    it('sends an event with the screen width', () => {
        setup('https://count.test/count').countEvent('enroll-classes');
        const [params] = sent();
        expect(params.get('p')).toBe('enroll-classes');
        expect(params.get('e')).toBe('true');
        expect(params.get('s')).toBe(String(window.screen.width));
    });

    it('sends nothing when no address is set', async () => {
        const service = setup('');
        service.countPages();
        service.countEvent('enroll-classes');
        await TestBed.inject(Router).navigateByUrl('/classes/add/1');
        expect(sendBeacon).not.toHaveBeenCalled();
    });
});
