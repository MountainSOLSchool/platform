import { CUSTOM_ELEMENTS_SCHEMA, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MountainSolApiService } from '@sol/angular/firebase/api';
import { UserService } from '@sol/auth/user';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import {
    PaymentCollectorComponent,
    WalletButtonComponent,
} from '@sol/payments/braintree-client';
import { NEVER, of } from 'rxjs';
import { DonateFullComponent } from './donate-full.component';
import { DonateComponent } from './donate.component';
import { PaymentComponent } from './payment.component';

const method = { nonce: 'nonce', deviceData: 'device', type: 'CreditCard' };

const pages: Array<[string, Type<unknown>, Record<string, unknown>, string]> = [
    [
        '/make-donation',
        DonateFullComponent,
        { donorName: 'Robin Alder', donorEmail: 'robin@example.com' },
        'donate',
    ],
    [
        '/make-payment',
        PaymentComponent,
        {
            payerName: 'Robin Alder',
            payerEmail: 'robin@example.com',
            street: '12 Sample St',
            city: 'Morgantown',
            state: 'WV',
            zip: '26505',
            purpose: 'First aid class',
            categoryId: 'first-aid',
            paymentAmount: 40,
        },
        'payment',
    ],
    ['/donate-venmo', DonateComponent, {}, 'donateVenmo'],
];

describe.each(pages)('%s, ready to pay', (_, page, answers, charge) => {
    const call = jest.fn(() => NEVER);

    function open(): HTMLElement {
        call.mockClear();
        TestBed.configureTestingModule({
            providers: [
                { provide: FirebaseFunctionsService, useValue: { call } },
                {
                    provide: UserService,
                    useValue: { getUser: () => of(null) },
                },
                {
                    provide: MountainSolApiService,
                    useValue: {
                        getPaymentCategories: () => of({ categories: [] }),
                    },
                },
            ],
        });
        // The payment provider's own parts don't run in these tests.
        TestBed.overrideComponent(page, {
            remove: {
                imports: [PaymentCollectorComponent, WalletButtonComponent],
            },
            add: { schemas: [CUSTOM_ELEMENTS_SCHEMA] },
        });
        const fixture = TestBed.createComponent(page);
        const instance = fixture.componentInstance as Record<
            string,
            { set(value: unknown): void }
        >;
        Object.entries({ ...answers, paymentMethodData: method }).forEach(
            ([name, value]) => instance[name].set(value)
        );
        fixture.detectChanges();
        return fixture.nativeElement;
    }

    it('charges when the button is pressed', () => {
        open().querySelector<HTMLButtonElement>('.submit')?.click();
        expect(call).toHaveBeenCalledWith(charge, expect.anything());
    });

    it('charges nothing when Enter is pressed in a box', () => {
        // Enter presses a form's first submit button, which jsdom doesn't do.
        const form = open().querySelector('form');
        expect(form?.querySelectorAll('input').length).toBeGreaterThan(0);
        form?.querySelector<HTMLElement>(
            'button:not([type]), [type=submit]'
        )?.click();
        expect(call).not.toHaveBeenCalled();
    });
});
