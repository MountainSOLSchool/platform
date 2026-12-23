import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { PaymentService } from '../../services/payment.service';
import { WalletButtonComponent } from './wallet-button.component';
import { findWallet, type Wallet } from './wallets';

jest.mock('../../services/payment.service', () => ({
    PaymentService: class {},
}));
jest.mock('./wallets', () => ({ findWallet: jest.fn() }));

describe('WalletButtonComponent', () => {
    const open = jest.fn<Promise<void>, Parameters<Wallet['open']>>();
    const charge = jest.fn();

    const setUp = async (missing?: string) => {
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: PaymentService,
                    useValue: { getToken: () => of('token') },
                },
            ],
        });
        const fixture = TestBed.createComponent(WalletButtonComponent);
        fixture.componentRef.setInput('total', 25);
        fixture.componentRef.setInput('charge', charge);
        fixture.componentRef.setInput('missing', missing);
        const page: HTMLElement = fixture.nativeElement;
        const settle = async () => {
            fixture.detectChanges();
            await new Promise((resolve) => setTimeout(resolve));
            fixture.detectChanges();
        };
        await settle();
        return {
            fixture,
            settle,
            button: () => page.querySelector('button'),
            message: () => page.querySelector('[role=alert]')?.textContent,
            tap: async () => {
                page.querySelector('button')?.click();
                await settle();
            },
        };
    };

    beforeEach(() => {
        jest.resetAllMocks();
        jest.spyOn(console, 'warn').mockImplementation();
        open.mockResolvedValue();
        jest.mocked(findWallet).mockResolvedValue({ open });
    });

    it.each([
        ['there is no wallet', () => Promise.resolve(undefined)],
        ['Braintree fails', () => Promise.reject(new Error('down'))],
    ])('shows nothing when %s', async (_, answer) => {
        jest.mocked(findWallet).mockImplementation(answer);
        const { button } = await setUp();
        expect(button()).toBeNull();
    });

    it("says what's missing before it opens, until it's filled in", async () => {
        const { fixture, tap, settle, message } = await setUp('Add your name.');
        await tap();
        expect(message()).toBe('Add your name.');
        expect(open).not.toHaveBeenCalled();

        fixture.componentRef.setInput('missing', undefined);
        await settle();
        expect(message()).toBeUndefined();
        await tap();
        expect(open).toHaveBeenCalledWith(25, expect.any(Function));
    });

    it('only says nobody was charged when that is certain', async () => {
        const { tap, message } = await setUp();
        open.mockImplementationOnce(async () => {
            throw new Error('not registered');
        });
        await tap();
        expect(message()).toContain("you haven't been charged");

        charge.mockImplementation(async () => {
            throw new Error('lost');
        });
        open.mockImplementationOnce(async (total, pay) => {
            await pay({ nonce: '', deviceData: '', type: '' }, total);
        });
        await tap();
        expect(message()).toContain("We can't tell");
    });
});
