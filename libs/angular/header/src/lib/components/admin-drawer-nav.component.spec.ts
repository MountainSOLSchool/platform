import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AdminDrawerNavComponent } from './admin-drawer-nav.component';

describe('AdminDrawerNavComponent', () => {
    let fixture: ComponentFixture<AdminDrawerNavComponent>;
    let nav: HTMLElement;

    async function render(url: string, inputs: Record<string, boolean> = {}) {
        TestBed.configureTestingModule({
            imports: [AdminDrawerNavComponent],
            providers: [provideRouter([{ path: '**', children: [] }])],
        });
        await TestBed.inject(Router).navigateByUrl(url);
        fixture = TestBed.createComponent(AdminDrawerNavComponent);
        for (const [name, value] of Object.entries({
            isAdmin: true,
            ...inputs,
        }))
            fixture.componentRef.setInput(name, value);
        fixture.detectChanges();
        nav = fixture.nativeElement;
    }

    const labels = (selector: string) =>
        [...nav.querySelectorAll(selector)].map((row) =>
            row.textContent?.trim()
        );
    const area = (label: string) =>
        [...nav.querySelectorAll<HTMLElement>('.area')].find(
            (row) => row.querySelector('.label')?.textContent === label
        );
    const current = () => labels('[aria-current=page]');

    function search(words: string) {
        const input = nav.querySelector('input') as HTMLInputElement;
        input.value = words;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        return input;
    }

    it('opens only the area the page is in', async () => {
        await render('/admin/units?student=1');
        expect(labels('.area .label')).toEqual([
            'Dashboard',
            'Classes',
            'Students',
            'Enrollment',
            'Money',
            'Admin Guide',
        ]);
        expect(labels('.page')).toEqual([
            'Student Info Sheets',
            'Student Units',
            'Family Contact Lists',
            'T-shirt Sizes',
        ]);
        expect(current()).toEqual(['Student Units']);
    });

    it('stays on Manage Classes while a class is edited', async () => {
        await render('/admin/classes/management/edit/1');
        expect(current()).toEqual(['Manage Classes']);
    });

    it('goes to the first page of another area, and opens it', async () => {
        await render('/admin');
        expect(labels('.page')).toEqual([]);
        area('Money')?.click();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(TestBed.inject(Router).url).toBe('/admin/checks');
        expect(current()).toEqual(['Checks']);
    });

    it('opens an area in place when the menu covers the page', async () => {
        await render('/admin', { isOverlay: true });
        area('Money')?.click();
        fixture.detectChanges();
        expect(TestBed.inject(Router).url).toBe('/admin');
        expect(labels('.page')).toEqual(['Checks', 'Payment Categories']);
        area('Money')?.click();
        fixture.detectChanges();
        expect(labels('.page')).toEqual([]);
    });

    it('shows Finance only to finance users', async () => {
        await render('/admin/checks', { isFinance: true });
        expect(labels('.page')).toContain('Finance');
        fixture.componentRef.setInput('isFinance', false);
        fixture.detectChanges();
        expect(labels('.page')).not.toContain('Finance');
    });

    it('gives medic staff only what they can open, already open', async () => {
        await render('/account/manage', { isAdmin: false, isMedicAdmin: true });
        expect(labels('.area .label')).toEqual(['Medic', 'Admin Guide']);
        expect(labels('.page')).toEqual([
            'Manage Medic Classes',
            'Medic Enrollments',
        ]);
    });

    it('finds pages by name first, then by area', async () => {
        await render('/admin');
        search('enrollment');
        expect(labels('.result').map((row) => row?.split(/\s{2,}/)[0])).toEqual(
            [
                'Enrollments',
                'Enrollment Messages',
                'Discounts',
                'Permissions',
            ].map((label) => expect.stringContaining(label))
        );
        search('zebra');
        expect(nav.textContent).toContain('No pages match.');
    });

    it('opens the first result on Enter and clears the search', async () => {
        await render('/admin');
        const input = search('shirt');
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await fixture.whenStable();
        fixture.detectChanges();
        expect(TestBed.inject(Router).url).toBe('/admin/t-shirts');
        expect(input.value).toBe('');
        expect(current()).toEqual(['T-shirt Sizes']);
    });
});
