import type { Page, Route } from '@playwright/test';

const GATEWAY = 'https://api.sandbox.braintreegateway.com/merchants/e2e';
const GRAPHQL = 'https://payments.sandbox.braintree-api.com/graphql';
const HEADERS = {
    'access-control-allow-origin': '*',
    'access-control-allow-headers': '*',
    'access-control-allow-methods': '*',
};

interface StubCard {
    nonce: string;
    type: 'CreditCard';
    details: Record<string, string>;
}

/**
 * Braintree's own card boxes, from its public site, with a made-up account
 * behind them. No keys needed, and nothing typed leaves the computer: every
 * request to Braintree's gateway is answered here.
 */
export class BraintreeStub {
    challenges: Array<string> = [];
    hasVenmo = true;
    saved: Array<StubCard> = [];
    /** Given to new cards in turn. The emulator refuses some, by name. */
    nonces: Array<string> = [];
    /** What each new card was asked to do: save it or not. */
    readonly savedOnTokenize: Array<boolean> = [];

    static card(nonce: string, lastFour = '4242'): StubCard {
        return {
            nonce,
            type: 'CreditCard',
            details: {
                cardType: 'Visa',
                lastFour,
                lastTwo: lastFour.slice(2),
                bin: '411111',
                expirationMonth: '12',
                expirationYear: '2030',
            },
        };
    }

    async install(page: Page): Promise<void> {
        const answer = (route: Route, json: object) =>
            route.fulfill({ json, headers: HEADERS });
        const token = Buffer.from(
            JSON.stringify({
                version: 2,
                environment: 'sandbox',
                authorizationFingerprint: 'e2e?customer_id=e2e',
                configUrl: `${GATEWAY}/client_api/v1/configuration`,
            })
        ).toString('base64');
        await page.route('**/api/paymentToken', (route) =>
            answer(route, { data: token })
        );
        await page.route('https://c.paypal.com/**', (route) =>
            route.fulfill({ contentType: 'text/javascript', body: '' })
        );
        await page.route(`${GATEWAY}/client_api/v1/**`, async (route) => {
            const url = route.request().url();
            if (route.request().method() === 'OPTIONS')
                return answer(route, {});
            if (url.includes('/configuration'))
                return answer(route, this.settings());
            if (url.includes('/credit_cards')) {
                const { creditCard } = route.request().postDataJSON();
                const isSaved = !!creditCard.options?.validate;
                this.savedOnTokenize.push(isSaved);
                const card = BraintreeStub.card(
                    this.nonces.shift() ?? `e2e-${crypto.randomUUID()}`,
                    creditCard.number.slice(-4)
                );
                if (isSaved)
                    this.saved.unshift({
                        ...card,
                        nonce: `again-${card.nonce}`,
                    });
                return answer(route, { creditCards: [card] });
            }
            return answer(route, { paymentMethods: this.saved });
        });
        await page.route(GRAPHQL, async (route) => {
            if (route.request().method() === 'OPTIONS')
                return answer(route, {});
            const { operationName, variables } = route.request().postDataJSON();
            if (operationName === 'DeletePaymentMethodFromSingleUseToken')
                this.saved = this.saved.filter(
                    ({ nonce }) => nonce !== variables.input.singleUseTokenId
                );
            const venmoPaymentContext = {
                id: 'context',
                status: 'CREATED',
                createdAt: '2030-01-01T00:00:00Z',
                expiresAt: '2030-01-01T01:00:00Z',
            };
            return answer(route, {
                data: { createVenmoPaymentContext: { venmoPaymentContext } },
            });
        });
    }

    private settings(): object {
        return {
            environment: 'sandbox',
            merchantId: 'e2e',
            assetsUrl: 'https://assets.braintreegateway.com',
            clientApiUrl: `${GATEWAY}/client_api`,
            challenges: this.challenges,
            creditCards: {
                supportedCardTypes: ['Visa', 'MasterCard', 'Discover'],
            },
            ...(this.hasVenmo && {
                payWithVenmo: {
                    merchantId: 'e2e',
                    accessToken: 'e2e',
                    environment: 'sandbox',
                },
            }),
        };
    }
}
