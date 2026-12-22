import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { UsageCountService } from '@sol/angular/usage-counts';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type { PermissionDocument } from '@sol/student/domain';
import { of } from 'rxjs';
import { FamilyStore } from '../details/family.store';
import { EnrollSteps } from '../enroll-steps';
import { PermissionsComponent } from './permissions.component';

/** Summaries are off for now, so the browser tests can't see them on. */
describe('PermissionsComponent', () => {
    const show = async (summary: Array<string>) => {
        window.scrollTo = jest.fn();
        const document: PermissionDocument = {
            id: 'medical',
            version: 1,
            title: 'Medical release',
            summary,
            text: 'Every word of it.',
        };
        TestBed.configureTestingModule({
            imports: [PermissionsComponent],
            providers: [
                provideRouter([]),
                { provide: UsageCountService, useValue: {} },
                {
                    provide: FirebaseFunctionsService,
                    useValue: { call: () => of({ permissions: [document] }) },
                },
                {
                    provide: EnrollSteps,
                    useValue: { isSigned: signal(false) },
                },
                {
                    provide: FamilyStore,
                    useValue: {
                        loaded: { hasValue: () => true },
                        signature: signal(undefined),
                        nextEntry: signal(undefined),
                        going: signal([{ id: 'fern', firstName: 'Fern' }]),
                        accountEmail: signal('robin@test.com'),
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(PermissionsComponent);
        await fixture.whenStable();
        fixture.detectChanges();
        return (fixture.nativeElement as HTMLElement).textContent ?? '';
    };

    it('shows the full text right away when there is no summary', async () => {
        const text = await show([]);
        expect(text).toContain('Every word of it.');
        expect(text).toContain('read both all the way through');
        expect(text).not.toMatch(/short version|Read the full text/i);
    });

    it('shows an approved summary first, with the full text a tap away', async () => {
        const text = await show(['We call you first.']);
        expect(text).toContain('We call you first.');
        expect(text).toMatch(/Read the full\s+text/);
        expect(text).not.toContain('Every word of it.');
    });
});
