import {
    ChangeDetectionStrategy,
    Component,
    forwardRef,
    input,
    output,
    signal,
} from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { UsageCountService } from '@sol/angular/usage-counts';
import type { SemesterClass } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { PaymentCollectorComponent } from '@sol/payments/braintree-client';
import type {
    CheckoutRequest,
    CheckoutResponse,
    PriceCheckoutResponse,
} from '@sol/ts/firebase/api-types';
import { of } from 'rxjs';
import { FamilyStore } from '../details/family.store';
import { EnrollStore } from '../enroll.store';
import { EnrollSteps } from '../enroll-steps';
import { PayComponent } from './pay.component';

jest.mock('@sol/payments/braintree-client', () => ({
    PaymentCollectorComponent: class {},
}));

const CARD = { nonce: 'nonce', deviceData: '{}' };

/** Stands in for Braintree's form, which needs Braintree's servers. */
@Component({
    changeDetection: ChangeDetectionStrategy.OnPush,
    selector: 'sol-payment-collector',
    template: `
        <button (click)="isFilled = true">Type last digit</button>
        <button (click)="paymentMethod.emit(card)">Fill card</button>
    `,
    providers: [
        {
            provide: PaymentCollectorComponent,
            useExisting: forwardRef(() => CardFormComponent),
        },
    ],
})
class CardFormComponent {
    readonly randomValueThatResetsPaymentCollector = input<string>();
    readonly paymentMethod = output<typeof CARD>();
    protected readonly card = CARD;
    protected isFilled = false;

    hasDetails(): boolean {
        return this.isFilled;
    }
}

const creek = { id: 'creek', title: 'Creek Walk', cost: 100 } as SemesterClass;
const resource = <T>(value: T) => ({
    value: () => value,
    hasValue: () => true,
    error: () => undefined,
    reload: jest.fn(),
});

/** Paying with a card, which the browser tests can't do without Braintree. */
describe('PayComponent', () => {
    let answers: Array<CheckoutResponse>;
    let sent: Array<CheckoutRequest>;
    let check: PriceCheckoutResponse['check'];
    const finish = jest.fn();

    const setUp = async () => {
        await TestBed.configureTestingModule({
            imports: [PayComponent],
            providers: [
                provideRouter([]),
                EnrollSteps,
                {
                    provide: UsageCountService,
                    useValue: { countEvent: jest.fn() },
                },
                {
                    provide: FirebaseFunctionsService,
                    useValue: {
                        call: (name: string, body: CheckoutRequest) => {
                            if (name === 'checkout') {
                                sent.push(body);
                                return of(answers.shift());
                            }
                            return of({
                                total: 100,
                                check,
                                children: [
                                    {
                                        total: 100,
                                        originalTotal: 100,
                                        discounts: [],
                                    },
                                ],
                            });
                        },
                    },
                },
                {
                    provide: FamilyStore,
                    useValue: {
                        loaded: resource({}),
                        going: signal([
                            {
                                id: 'fern',
                                firstName: 'Fern',
                                enrolledClassIds: [],
                                signedSemesterIds: [],
                            },
                        ]),
                        taking: signal({}),
                        nextEntry: signal(undefined),
                        signature: signal({ name: 'Robin Alder' }),
                    },
                },
                {
                    provide: EnrollStore,
                    useValue: {
                        catalog: resource([]),
                        picks: signal({
                            creek: { semesterId: 's', optionIds: [] },
                        }),
                        pickCount: signal(1),
                        codes: signal([]),
                        pickedClasses: signal([creek]),
                        semesters: signal([]),
                        multiClassDiscount: signal(undefined),
                        finish,
                    },
                },
            ],
        })
            .overrideComponent(PayComponent, {
                remove: { imports: [PaymentCollectorComponent] },
                add: { imports: [CardFormComponent] },
            })
            .compileComponents();
        const fixture = TestBed.createComponent(PayComponent);
        const navigate = jest
            .spyOn(TestBed.inject(Router), 'navigate')
            .mockResolvedValue(true);
        await fixture.whenStable();
        fixture.detectChanges();
        const page: HTMLElement = fixture.nativeElement;
        const tap = (text: string) => {
            fixture.detectChanges();
            [...page.querySelectorAll('button')]
                .find((button) => button.textContent?.includes(text))!
                .click();
            fixture.detectChanges();
        };
        const click = async (text: string) => {
            tap(text);
            // Paying is a promise, which Angular doesn't wait for.
            do {
                await new Promise((done) => setTimeout(done, 5));
                await fixture.whenStable();
            } while (page.textContent?.includes('Working on it'));
            fixture.detectChanges();
        };
        return { page, tap, click, navigate };
    };

    beforeEach(() => {
        window.scrollTo = jest.fn();
        finish.mockClear();
        sent = [];
        check = undefined;
        answers = [{ enrolled: { total: 100, email: 'robin@test.com' } }];
    });

    it('sends the card with the total that was shown', async () => {
        const { click, navigate } = await setUp();
        await click('Fill card');
        await click('Pay $100');
        expect(sent).toEqual([
            expect.objectContaining({
                expectedTotal: 100,
                paymentMethod: CARD,
            }),
        ]);
        expect(finish).toHaveBeenCalled();
        expect(navigate).toHaveBeenCalledWith(['/enroll/done'], {
            replaceUrl: true,
        });
    });

    it('waits when Pay is tapped before Braintree is done with the card', async () => {
        const { page, tap, click } = await setUp();
        await click('Type last digit');
        tap('Pay $100');
        expect(page.textContent).toContain('Working on it. Please wait…');
        expect(sent).toEqual([]);
        expect(page.querySelector('[role=alert]')).toBeNull();
        await click('Fill card');
        // Paying carries on after the tap that filled in the card.
        await new Promise((resolve) => setTimeout(resolve));
        expect(sent).toEqual([
            expect.objectContaining({ paymentMethod: CARD }),
        ]);
        expect(finish).toHaveBeenCalled();
    });

    it('sends no card, and says so, when they pay by check', async () => {
        check = {
            code: 'MAILIT',
            payTo: 'Sample School',
            mailTo: 'PO Box 1',
            dueOn: '2027-01-05',
        };
        const { page, click } = await setUp();
        expect(page.querySelector('sol-payment-collector')).toBeNull();
        expect(page.textContent).toContain('Tuesday, January 5');
        await click('Enroll and send a check');
        expect(sent).toEqual([
            expect.objectContaining({ expectedTotal: 100, isByCheck: true }),
        ]);
        expect(sent[0]).not.toHaveProperty('paymentMethod');
        expect(finish).toHaveBeenCalled();
    });

    it.each([
        ['declined' as const, 'as a new payment', false],
        ['unsure' as const, 'as the same payment, never a second one', true],
        ['inProgress' as const, 'as the same payment', true],
    ])('after %s, tries again %s', async (reason, _, isSame) => {
        answers.unshift({ refused: { reason } });
        const { page, click } = await setUp();
        await click('Fill card');
        await click('Pay $100');
        expect(page.querySelector('[role=alert]')).not.toBeNull();

        // The first card details are used up.
        await click('Pay $100');
        expect(sent).toHaveLength(1);
        await click('Fill card');
        await click('Pay $100');
        expect(sent).toHaveLength(2);
        expect(sent[0].checkoutId === sent[1].checkoutId).toBe(isSame);
    });
});
