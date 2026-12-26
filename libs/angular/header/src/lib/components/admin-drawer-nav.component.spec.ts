import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AdminDrawerNavComponent } from './admin-drawer-nav.component';

describe('AdminDrawerNavComponent', () => {
    function render(isFinance: boolean): HTMLElement {
        TestBed.configureTestingModule({
            imports: [AdminDrawerNavComponent],
            providers: [provideRouter([])],
        });
        const fixture = TestBed.createComponent(AdminDrawerNavComponent);
        fixture.componentRef.setInput('isFinance', isFinance);
        fixture.detectChanges();
        return fixture.nativeElement;
    }

    it('hides the Finance link from admins who are not finance users', () => {
        const nav = render(false);
        expect(nav.querySelector('a[href="/admin/finance"]')).toBeNull();
        expect(
            nav.querySelector('a[href="/admin/payment-categories"]')
        ).not.toBeNull();
    });

    it('opens Student Units inside the portal', () => {
        expect(
            render(false).querySelector('a[href="/admin/units"]')?.textContent
        ).toContain('Student Units');
    });

    it('shows the Finance link to finance users', () => {
        expect(
            render(true).querySelector('a[href="/admin/finance"]')
        ).not.toBeNull();
    });
});
