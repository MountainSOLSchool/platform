import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import {
    client,
    dataCollector,
    hostedFields,
    vaultManager,
    venmo,
} from 'braintree-web';
import { of, switchMap, timer } from 'rxjs';
import { PaymentService } from '../../services/payment.service';
import {
    type CollectedPayment,
    PaymentCollectorComponent,
} from './payment-collector.component';

jest.mock('../../services/payment.service', () => ({
    PaymentService: class {},
}));
jest.mock('braintree-web', () => ({
    client: { create: jest.fn() },
    dataCollector: { create: jest.fn() },
    hostedFields: { create: jest.fn() },
    vaultManager: { create: jest.fn() },
    venmo: { create: jest.fn(), isBrowserSupported: jest.fn() },
}));

const visa = (nonce: string, more = {}) => ({
    nonce,
    type: 'CreditCard',
    details: {
        cardType: 'Visa',
        lastFour: '1111',
        expirationMonth: '12',
        expirationYear: '2030',
    },
    ...more,
});
const VENMO_ACCOUNT = {
    nonce: 'venmo-nonce',
    type: 'VenmoAccount',
    details: { username: 'robin' },
};
const isBrowserSupported = (
    venmo as unknown as { isBrowserSupported: jest.Mock }
).isBrowserSupported;

type FieldState = Record<string, boolean>;

/** Not `mockRejectedValue`: zone.js reports those before they're caught. */
const fails = (error: unknown) => async () => {
    throw error;
};

/** Braintree's boxes, which only its own pages can draw. */
class FakeFields {
    readonly listeners: Record<string, (event: object) => void> = {};
    readonly fields: Record<string, FieldState>;
    cards = [{ niceType: 'Visa' }];
    readonly tokenize = jest.fn();
    readonly clear = jest.fn().mockResolvedValue(undefined);
    readonly teardown = jest.fn().mockResolvedValue(undefined);
    readonly setAttribute = jest.fn().mockResolvedValue(undefined);
    readonly removeAttribute = jest.fn().mockResolvedValue(undefined);
    readonly setMessage = jest.fn();

    constructor(names: Array<string>) {
        this.fields = Object.fromEntries(
            names.map((name) => [
                name,
                { isEmpty: true, isValid: false, isPotentiallyValid: true },
            ])
        );
    }

    on(name: string, listener: (event: object) => void) {
        this.listeners[name] = listener;
    }

    say(name: string, emittedBy: string, state: FieldState = {}) {
        Object.assign(this.fields[emittedBy], state);
        this.listeners[name]({
            emittedBy,
            fields: this.fields,
            cards: this.cards,
        });
    }

    fillIn() {
        for (const name of Object.keys(this.fields))
            this.say('validityChange', name, { isEmpty: false, isValid: true });
    }
}

describe('PaymentCollectorComponent', () => {
    let boxes: FakeFields;
    let settings: Record<string, unknown>;
    const getToken = jest.fn();
    const fetchPaymentMethods = jest.fn();
    const deletePaymentMethod = jest.fn();
    const askVenmo = jest.fn();
    const hasTokenizationResult = jest.fn();
    const isSure = jest.fn();

    const setUp = async (inputs: Record<string, unknown> = {}) => {
        TestBed.configureTestingModule({
            providers: [
                { provide: PaymentService, useValue: { getToken } },
                {
                    provide: MatDialog,
                    useValue: {
                        open: () => ({ afterClosed: () => of(isSure()) }),
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(PaymentCollectorComponent);
        for (const [name, value] of Object.entries(inputs))
            fixture.componentRef.setInput(name, value);
        const sent: Array<CollectedPayment | undefined> = [];
        fixture.componentInstance.paymentMethod.subscribe((payment) =>
            sent.push(payment)
        );
        const page: HTMLElement = fixture.nativeElement;
        const settle = async (ms = 0) => {
            for (let i = 0; i < 4; i++) {
                fixture.detectChanges();
                await new Promise((resolve) => setTimeout(resolve, ms / 4));
            }
            fixture.detectChanges();
        };
        await settle();
        return {
            fixture,
            page,
            sent,
            settle,
            collector: fixture.componentInstance,
            latest: () => sent[sent.length - 1],
            choices: () =>
                [...page.querySelectorAll('mat-radio-button')].map((choice) =>
                    choice.textContent?.trim().replace(/\s+/g, ' ')
                ),
            choose: async (text: string) => {
                [...page.querySelectorAll('mat-radio-button')]
                    .find((choice) => choice.textContent?.includes(text))!
                    .querySelector('input')!
                    .click();
                await settle();
            },
            tap: async (text: string) => {
                [...page.querySelectorAll('button')]
                    .find((button) =>
                        (
                            button.getAttribute('aria-label') ??
                            button.textContent
                        )?.includes(text)
                    )!
                    .click();
                await settle();
            },
            startOver: async (value: string) => {
                fixture.componentRef.setInput(
                    'randomValueThatResetsPaymentCollector',
                    value
                );
                await settle();
            },
        };
    };

    beforeEach(() => {
        jest.resetAllMocks();
        jest.spyOn(console, 'warn').mockImplementation();
        settings = {
            challenges: [],
            creditCards: { supportedCardTypes: ['Visa', 'Discover'] },
            payWithVenmo: {},
        };
        getToken.mockReturnValue(of('token'));
        jest.mocked(client.create).mockImplementation(
            async () =>
                ({
                    getConfiguration: () => ({
                        gatewayConfiguration: settings,
                    }),
                }) as never
        );
        jest.mocked(dataCollector.create).mockResolvedValue({
            deviceData: 'device',
        } as never);
        jest.mocked(vaultManager.create).mockResolvedValue({
            fetchPaymentMethods,
            deletePaymentMethod,
        } as never);
        fetchPaymentMethods.mockResolvedValue([]);
        jest.mocked(hostedFields.create).mockImplementation((async ({
            fields,
        }: {
            fields: object;
        }) => {
            boxes = new FakeFields(Object.keys(fields));
            boxes.tokenize.mockResolvedValue(visa('new-nonce'));
            return boxes;
        }) as never);
        isBrowserSupported.mockReturnValue(true);
        jest.mocked(venmo.create).mockResolvedValue({
            tokenize: askVenmo,
            hasTokenizationResult,
            teardown: jest.fn(),
        } as never);
    });

    describe('a new card', () => {
        it('gives nothing until it is all filled in, then the card', async () => {
            const { collector, sent, latest, settle } = await setUp();
            expect(sent).toEqual([undefined]);
            boxes.say('validityChange', 'number', {
                isEmpty: false,
                isValid: true,
            });
            await settle(300);
            expect(collector.hasDetails()).toBe(false);
            expect(boxes.tokenize).not.toHaveBeenCalled();

            boxes.fillIn();
            // Pay can be tapped before Braintree is done.
            expect(collector.hasDetails()).toBe(true);
            expect(latest()).toBeUndefined();
            await settle(300);
            expect(latest()).toEqual({
                nonce: 'new-nonce',
                deviceData: 'device',
                type: 'CreditCard',
                paymentDetails: visa('').details,
            });
            expect(collector.hasDetails()).toBe(true);
            expect(boxes.clear).toHaveBeenCalledWith('number');
        });

        it.each([
            ['saves it for a family', false, true],
            ["doesn't save it for a guest", true, false],
        ])('%s', async (_, anonymous, vault) => {
            const { page, settle } = await setUp({ anonymous });
            boxes.fillIn();
            await settle(300);
            expect(boxes.tokenize).toHaveBeenCalledTimes(1);
            expect(boxes.tokenize).toHaveBeenCalledWith({ vault });
            expect(!!page.querySelector('[aria-label^="Remove"]')).toBe(vault);
            expect(getToken).toHaveBeenCalledWith(anonymous);
            expect(fetchPaymentMethods).toHaveBeenCalledTimes(vault ? 1 : 0);
        });

        it('asks only for what Braintree is set to check', async () => {
            const { page } = await setUp();
            expect(Object.keys(boxes.fields)).toEqual([
                'number',
                'expirationDate',
            ]);
            expect(page.textContent).not.toContain('Security code');

            TestBed.resetTestingModule();
            settings['challenges'] = ['cvv', 'postal_code'];
            await setUp();
            expect(Object.keys(boxes.fields)).toEqual([
                'number',
                'expirationDate',
                'cvv',
                'postalCode',
            ]);
        });

        it('waits for the whole ZIP code', async () => {
            settings['challenges'] = ['postal_code'];
            const { settle } = await setUp();
            boxes.fields['postalCode']['isFocused'] = true;
            boxes.fillIn();
            await settle(300);
            expect(boxes.tokenize).not.toHaveBeenCalled();
            boxes.say('blur', 'postalCode', { isFocused: false });
            await settle(300);
            expect(boxes.tokenize).toHaveBeenCalledTimes(1);
        });

        it("says what's wrong, on the page and in the box", async () => {
            const { page, settle } = await setUp();
            boxes.say('blur', 'number', { isEmpty: false });
            boxes.say('blur', 'expirationDate');
            boxes.say('focus', 'number');
            await settle();
            const problems = [...page.querySelectorAll('.problem')].map(
                (problem) => problem.textContent
            );
            expect(problems).toEqual([
                "That card number isn't right.",
                'Enter the expiration date.',
            ]);
            expect(boxes.setMessage).toHaveBeenCalledWith({
                field: 'number',
                message: "That card number isn't right.",
            });
            expect(boxes.setAttribute).toHaveBeenCalledWith({
                field: 'number',
                attribute: 'aria-invalid',
                value: true,
            });
            boxes.fillIn();
            await settle();
            expect(page.querySelector('.problem')).toBeNull();
        });

        it.each([
            ['American Express', false],
            // Braintree runs these as Discover.
            ['Diners Club', true],
        ])('%s: taken is %s', async (niceType, isTaken) => {
            const { page, collector, settle } = await setUp();
            boxes.cards = [{ niceType }];
            boxes.fillIn();
            boxes.say('blur', 'number');
            await settle(300);
            expect(boxes.tokenize).toHaveBeenCalledTimes(isTaken ? 1 : 0);
            expect(collector.hasDetails()).toBe(isTaken);
            expect(
                page.textContent?.includes("can't take this kind of card")
            ).toBe(!isTaken);
        });

        it('can be tried again when Braintree refuses it', async () => {
            const { page, collector, latest, settle, tap } = await setUp();
            boxes.tokenize.mockRejectedValueOnce({
                code: 'HOSTED_FIELDS_TOKENIZATION_NETWORK_ERROR',
            });
            boxes.fillIn();
            await settle(300);
            expect(page.querySelector('[role=alert]')?.textContent).toContain(
                "couldn't check the card"
            );
            expect(collector.hasDetails()).toBe(false);
            expect(latest()).toBeUndefined();
            await tap('Try this card again');
            expect(latest()?.nonce).toBe('new-nonce');
        });
    });

    describe('saved cards', () => {
        beforeEach(() => {
            fetchPaymentMethods.mockResolvedValue([
                visa('saved'),
                visa('subscribed', { hasSubscription: true }),
                VENMO_ACCOUNT,
            ]);
        });

        it('are listed, and only used once picked', async () => {
            const { sent, latest, choices, choose, collector } = await setUp();
            expect(choices()).toEqual([
                'Visa ending in 1111 Expires 12/2030',
                'Visa ending in 1111 Expires 12/2030',
                'Another card',
                'Venmo',
            ]);
            expect(sent).toEqual([undefined]);
            expect(collector.hasDetails()).toBe(false);
            await choose('Visa');
            expect(latest()?.nonce).toBe('saved');
            expect(collector.hasDetails()).toBe(true);
            await choose('Another card');
            expect(latest()).toBeUndefined();
        });

        it('are fetched again when a payment fails, with none picked', async () => {
            const { latest, choose, startOver } = await setUp();
            await choose('Visa');
            fetchPaymentMethods.mockResolvedValue([visa('fresh')]);
            await startOver('1');
            expect(latest()).toBeUndefined();
            await choose('Visa');
            expect(latest()?.nonce).toBe('fresh');
        });

        it('are removed only when they are sure', async () => {
            const { latest, choices, choose, tap } = await setUp();
            await choose('Visa');
            isSure.mockReturnValue(false);
            await tap('Remove');
            expect(deletePaymentMethod).not.toHaveBeenCalled();

            isSure.mockReturnValue(true);
            await tap('Remove');
            expect(deletePaymentMethod).toHaveBeenCalledWith('saved');
            expect(choices()).toHaveLength(3);
            expect(latest()).toBeUndefined();
        });

        it("can't be removed while a subscription uses them", async () => {
            const { page } = await setUp();
            expect(
                page.querySelectorAll('[aria-label^="Remove"]')
            ).toHaveLength(1);
        });

        it('stay when removing fails', async () => {
            deletePaymentMethod.mockImplementation(fails(new Error('down')));
            isSure.mockReturnValue(true);
            const { page, choices, tap } = await setUp();
            await tap('Remove');
            expect(choices()).toHaveLength(4);
            expect(page.querySelector('[role=alert]')?.textContent).toContain(
                "couldn't remove"
            );
        });

        it("don't stop a new card when they can't be listed", async () => {
            fetchPaymentMethods.mockRejectedValue(new Error('down'));
            const { choices } = await setUp();
            expect(choices()).toEqual(['Card', 'Venmo']);
        });
    });

    describe('starting over', () => {
        it('takes a new card after a guest was declined', async () => {
            const { latest, settle, startOver, choices } = await setUp({
                anonymous: true,
            });
            boxes.fillIn();
            await settle(300);
            expect(latest()?.nonce).toBe('new-nonce');
            await startOver('1');
            expect(latest()).toBeUndefined();
            expect(choices()).toEqual(['Card', 'Venmo']);

            boxes.tokenize.mockResolvedValue(visa('second'));
            boxes.fillIn();
            await settle(300);
            expect(latest()?.nonce).toBe('second');
        });
    });

    describe('Venmo', () => {
        const onAPhone = () =>
            jest
                .spyOn(navigator, 'userAgent', 'get')
                .mockReturnValue('Mozilla/5.0 (Linux; Android 16) Chrome/140');

        it.each([
            [
                "Braintree doesn't have it on",
                () => delete settings['payWithVenmo'],
            ],
            [
                "the browser can't open it",
                () => isBrowserSupported.mockReturnValue(false),
            ],
        ])('is left out when %s', async (_, turnOff) => {
            turnOff();
            const { page, choices } = await setUp();
            // Nothing to choose from, so just the card form.
            expect(choices()).toEqual([]);
            expect(page.querySelector('sol-card-fields')).not.toBeNull();
            expect(venmo.create).not.toHaveBeenCalled();
        });

        it('is left out when the page only wants cards', async () => {
            const { choices } = await setUp({ paymentMethods: ['card'] });
            expect(choices()).toEqual([]);
        });

        it('pays with the account they approve', async () => {
            askVenmo.mockResolvedValue(VENMO_ACCOUNT);
            const { page, latest, choose, tap, startOver } = await setUp();
            await choose('Venmo');
            expect(latest()).toBeUndefined();
            await tap('Continue with Venmo');
            expect(page.textContent).toContain('Paying with Venmo as robin');
            expect(latest()).toEqual({
                nonce: 'venmo-nonce',
                deviceData: 'device',
                type: 'VenmoAccount',
                paymentDetails: { username: 'robin' },
            });
            await startOver('1');
            expect(latest()).toBeUndefined();
        });

        it.each([
            ['VENMO_APP_CANCELED', false],
            ['VENMO_CUSTOMER_CANCELED', false],
            ['VENMO_CANCELED', true],
            ['VENMO_NETWORK_ERROR', true],
        ])('%s: explained is %s', async (code, isExplained) => {
            askVenmo.mockImplementation(fails({ code }));
            const { page, latest, choose, tap } = await setUp();
            await choose('Venmo');
            await tap('Continue with Venmo');
            expect(!!page.querySelector('[role=alert]')).toBe(isExplained);
            expect(latest()).toBeUndefined();
        });

        it('is picked up when the phone loads the page again', async () => {
            hasTokenizationResult.mockReturnValue(true);
            askVenmo.mockResolvedValue(VENMO_ACCOUNT);
            const { latest } = await setUp();
            expect(latest()?.nonce).toBe('venmo-nonce');
        });

        it('opens in a window on a computer, and in the app on a phone', async () => {
            await setUp();
            expect(venmo.create).toHaveBeenLastCalledWith(
                expect.objectContaining({
                    paymentMethodUsage: 'single_use',
                    allowDesktopWebLogin: true,
                })
            );
            TestBed.resetTestingModule();
            onAPhone();
            await setUp();
            const [options] = jest.mocked(venmo.create).mock.lastCall!;
            expect(options).not.toHaveProperty('paymentMethodUsage');
            expect(options).toMatchObject({
                allowNewBrowserTab: false,
                allowNonDefaultBrowsers: false,
                allowWebviews: true,
                mobileWebFallBack: true,
            });
        });

        it('leaves the card form working when it breaks', async () => {
            jest.mocked(venmo.create).mockRejectedValue(
                new Error('down') as never
            );
            const { page, latest, choose, settle } = await setUp();
            await choose('Venmo');
            expect(page.textContent).toContain("Venmo isn't working right now");
            await choose('Card');
            boxes.fillIn();
            await settle(300);
            expect(latest()?.nonce).toBe('new-nonce');
        });
    });

    describe('when something is blocked', () => {
        it.each([
            [
                'the token',
                () =>
                    getToken.mockReturnValueOnce(
                        timer(0).pipe(switchMap(fails(new Error('down'))))
                    ),
            ],
            [
                'Braintree',
                () =>
                    jest
                        .mocked(client.create)
                        .mockImplementationOnce(fails(new Error('down'))),
            ],
            [
                'the fraud check',
                () =>
                    jest
                        .mocked(dataCollector.create)
                        .mockRejectedValueOnce(new Error('blocked') as never),
            ],
        ])('%s: says so, and can try again', async (_, block) => {
            block();
            const { page, tap } = await setUp();
            expect(page.querySelector('sol-skeleton')).toBeNull();
            expect(page.textContent).toContain("couldn't load the ways to pay");
            await tap('Try again');
            expect(page.querySelector('sol-card-fields')).not.toBeNull();
        });

        it('the card boxes: says so, and can try again', async () => {
            jest.mocked(hostedFields.create).mockRejectedValueOnce(
                new Error('blocked') as never
            );
            const { page, choices, tap } = await setUp();
            expect(page.textContent).toContain("The card form didn't load");
            expect(choices()).toContain('Venmo');
            await tap('Try again');
            expect(page.querySelectorAll('.box')).toHaveLength(2);
        });
    });

    it('takes the boxes down with the page', async () => {
        const { fixture } = await setUp();
        fixture.destroy();
        expect(boxes.teardown).toHaveBeenCalled();
    });
});
