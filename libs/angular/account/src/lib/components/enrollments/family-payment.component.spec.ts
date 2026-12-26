import { TestBed } from '@angular/core/testing';
import type { FamilyPayment } from '@sol/ts/firebase/api-types';
import { FamilyPaymentComponent } from './family-payment.component';

const show = (change: Partial<FamilyPayment>, isCancelled = false): string => {
    const fixture = TestBed.createComponent(FamilyPaymentComponent);
    const payment: FamilyPayment = {
        id: 'payment',
        paidAtMs: Date.parse('2026-12-22T17:00:00Z'),
        transactionId: '',
        total: 100,
        saved: 0,
        refunded: 0,
        children: [
            {
                name: 'Fern Alder',
                classTitles: ['Creek Walk'],
                paid: change.total ?? 100,
                refunded: 0,
                isCancelled,
            },
        ],
        ...change,
    };
    fixture.componentRef.setInput('payment', payment);
    fixture.detectChanges();
    return fixture.nativeElement.textContent.replace(/\s+/g, ' ');
};

describe('FamilyPaymentComponent, paid by check', () => {
    it('says an unpaid one is due, never that it was paid', () => {
        const text = show({ check: { dueOn: '2027-01-05' } });
        expect(text).toContain('Check due Jan 5');
        expect(text).toContain("haven't received your check yet");
        expect(text).not.toContain('Paid by check');
    });

    it('says when it was received', () => {
        const text = show({
            check: { dueOn: '2027-01-05', receivedOn: '2027-01-03' },
        });
        expect(text).toContain('Paid by check, received January 3, 2027');
        expect(text).not.toContain('Check due');
    });

    it('owes nothing once all of it is cancelled', () => {
        const text = show({ total: 0, check: { dueOn: '2027-01-05' } }, true);
        expect(text).toContain('Cancelled');
        expect(text).toContain('$0');
        expect(text).not.toContain('due');
        expect(text).not.toContain('Free');
    });
});
