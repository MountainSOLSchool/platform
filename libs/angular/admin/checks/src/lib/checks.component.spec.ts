import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { schoolDay } from '@sol/classes/domain';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import type {
    FamilyCheck,
    GetChecksResponse,
} from '@sol/ts/firebase/api-types';
import { of } from 'rxjs';
import { ChecksComponent } from './checks.component';

const TODAY = schoolDay(Date.now());
const makeCheck = (change: Partial<FamilyCheck> = {}): FamilyCheck => ({
    checkoutId: 'checkout-1',
    amount: 200,
    returned: 0,
    enrolledAt: '2020-01-01T15:00:00.000Z',
    dueOn: '2099-01-15',
    payerName: 'Robin Alder',
    email: 'robin@test.com',
    children: [{ name: 'Fern Alder', classes: ['Creek Walk'], amount: 200 }],
    ...change,
});

describe('ChecksComponent', () => {
    let answers: Record<string, unknown>;
    const call = jest.fn((name: string, _body?: unknown) => of(answers[name]));

    const setUp = async (
        checks: Array<FamilyCheck>,
        instructions = { payTo: 'Sample School', mailTo: 'PO Box 1' }
    ) => {
        answers = {
            'checks/getChecks': {
                checks,
                instructions,
            } satisfies GetChecksResponse,
            'checks/markCheckReceived': { isDone: true },
            'checks/sendCheckReminder': { refused: 'remindedToday' },
            'checks/saveCheckInstructions': { isDone: true },
        };
        TestBed.configureTestingModule({
            imports: [ChecksComponent],
            providers: [
                provideRouter([]),
                { provide: FirebaseFunctionsService, useValue: { call } },
            ],
        });
        const fixture = TestBed.createComponent(ChecksComponent);
        const settle = async () => {
            await fixture.whenStable();
            fixture.detectChanges();
        };
        await settle();
        const page: HTMLElement = fixture.nativeElement;
        const click = async (text: string) => {
            [...page.querySelectorAll('button')]
                .find((button) => button.textContent?.includes(text))!
                .click();
            await settle();
        };
        return { page, click };
    };

    beforeEach(() => call.mockClear());

    it('shows what is owed, and which are late', async () => {
        const { page } = await setUp([
            makeCheck({ checkoutId: 'late', dueOn: '2020-01-15' }),
            makeCheck(),
            makeCheck({
                checkoutId: 'paid',
                amount: 999,
                received: { on: '2020-01-10', by: 'staff@test.com' },
            }),
        ]);
        expect(page.textContent).toContain('$400.00 owed');
        expect(page.textContent).toContain('1 late');
        expect(page.textContent).toContain('Fern Alder: Creek Walk');
        expect(page.textContent).not.toContain('$999.00');
    });

    it('marks one received for the amount shown, today unless changed', async () => {
        const { click } = await setUp([makeCheck()]);
        await click('Mark received');
        expect(call).toHaveBeenCalledTimes(1);
        await click('Save $200.00');
        expect(call).toHaveBeenCalledWith('checks/markCheckReceived', {
            checkoutId: 'checkout-1',
            amount: 200,
            receivedOn: TODAY,
            number: '',
        });
        // Loaded again, since someone else may have changed things too.
        expect(call).toHaveBeenLastCalledWith('checks/getChecks', undefined);
    });

    it('asks before emailing, and says why it did not', async () => {
        const { page, click } = await setUp([makeCheck()]);
        await click('Send reminder');
        expect(call).toHaveBeenCalledTimes(1);
        await click('Yes, send it');
        expect(page.querySelector('[role=alert]')?.textContent).toContain(
            'already sent a reminder today'
        );
    });

    it('says when families cannot use it yet, and sends no reminders', async () => {
        const { page } = await setUp([makeCheck()], { payTo: '', mailTo: '' });
        expect(page.textContent).toContain("can't pay by check yet");
        const remind = [...page.querySelectorAll('button')].find((button) =>
            button.textContent?.includes('Send reminder')
        );
        expect(remind?.disabled).toBe(true);
    });
});
