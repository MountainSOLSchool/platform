import { inject, Injectable } from '@angular/core';
import { ComponentStore } from '@ngrx/component-store';
import {
    catchError,
    filter,
    from,
    map,
    Observable,
    of,
    switchMap,
    take,
    tap,
} from 'rxjs';
import {
    type cardPaymentMethodPayload,
    type Dropin,
    create as createDropIn,
} from 'braintree-web-drop-in';
import { dataCollector, client } from 'braintree-web';
import { PaymentService } from '../../services/payment.service';

/** As Braintree decides it: an iPad says it's a Mac, but one with touch. */
const isComputer = () => {
    const { userAgent } = navigator;
    const isIpad = /mac/i.test(userAgent) && 'ontouchend' in document;
    return !/android|iphone|ipad|ipod/i.test(userAgent) && !isIpad;
};

@Injectable()
export class PaymentCollectorStore extends ComponentStore<{
    deviceData: string | undefined;
    token: string | undefined;
    dropInInstance: Dropin | undefined;
    nonce: string | undefined;
    paymentDetails: cardPaymentMethodPayload['details'] | undefined;
    paymentMethodType: string | undefined;
    isAnonymous: boolean;
    paymentMethods: string[];
    readyForUserInteraction: boolean;
}> {
    private readonly paymentService = inject(PaymentService);

    constructor() {
        super({
            deviceData: undefined,
            token: undefined,
            dropInInstance: undefined,
            nonce: undefined,
            paymentDetails: undefined,
            paymentMethodType: undefined,
            isAnonymous: false,
            paymentMethods: ['card'],
            readyForUserInteraction: false,
        });
    }

    readonly prepare = this.effect((prepare$) => {
        return prepare$.pipe(
            switchMap(() => {
                const instance = this.get().dropInInstance;
                if (!instance || !instance.isPaymentMethodRequestable()) {
                    return of(undefined);
                }
                return from(instance.requestPaymentMethod()).pipe(
                    tap((paymentMethod) => {
                        const details = paymentMethod.details;
                        this.patchState({
                            nonce: paymentMethod.nonce,
                            paymentDetails:
                                details as cardPaymentMethodPayload['details'],
                            paymentMethodType: paymentMethod.type,
                        });
                    }),
                    catchError(() => of(undefined))
                );
            })
        );
    });

    readonly loadToken$ = this.effect(
        (
            config$: Observable<
                | {
                      anonymous?: boolean;
                  }
                | undefined
            >
        ) => {
            return config$.pipe(
                switchMap((config) => {
                    const anonymous =
                        config?.anonymous ?? this.get().isAnonymous;
                    this.patchState({ isAnonymous: anonymous });

                    return this.paymentService.getToken(anonymous).pipe(
                        tap((token) => {
                            this.patchState({
                                token,
                            });
                        })
                    );
                })
            );
        }
    );

    readonly initialize = this.effect(
        (
            config$: Observable<{
                elementSelector: string;
                anonymous?: boolean;
                paymentMethods?: string[];
            }>
        ) => {
            return config$.pipe(
                switchMap((config) => {
                    const {
                        elementSelector,
                        anonymous = false,
                        paymentMethods,
                    } = config;

                    if (paymentMethods) {
                        this.patchState({ paymentMethods });
                    }

                    // Load token with anonymous flag
                    this.loadToken$({ anonymous });

                    return this.select(({ token }) => token).pipe(
                        filter((token): token is string => !!token),
                        take(1),
                        map((token) => {
                            client.create(
                                {
                                    authorization: token,
                                },
                                (err, clientInstance) => {
                                    dataCollector.create(
                                        {
                                            client: clientInstance,
                                            kount: true,
                                        },
                                        (err, collector) => {
                                            this.patchState({
                                                deviceData:
                                                    collector?.deviceData,
                                            });
                                        }
                                    );
                                }
                            );

                            const dropInOptions: any = {
                                authorization: token,
                                container: `#${elementSelector}`,
                                dataCollector: {
                                    kount: true,
                                },
                            };

                            if (!anonymous) {
                                dropInOptions.vaultManager = true;
                            }

                            if (this.get().paymentMethods.includes('venmo')) {
                                const venmoConfig = {
                                    allowNewBrowserTab: false,
                                    allowDesktopWebLogin: true,
                                    mobileWebFallBack: true,
                                    allowWebviews: true,
                                    // Without it, Braintree covers the page on
                                    // a computer and then never opens Venmo.
                                    // Phones pay in the app and don't need it.
                                    ...(isComputer() && {
                                        paymentMethodUsage: 'single_use',
                                    }),
                                };

                                dropInOptions.venmo = venmoConfig;
                            }

                            createDropIn(
                                dropInOptions,
                                (err, dropInInstance) => {
                                    if (err) {
                                        console.error(
                                            'Drop-in creation error:',
                                            err
                                        );
                                        return;
                                    }
                                    this.patchState({ dropInInstance });
                                    dropInInstance?.on(
                                        'paymentMethodRequestable',
                                        (event: {
                                            paymentMethodIsSelected: boolean;
                                            type: string;
                                        }) => {
                                            // Prepare when ready for user interaction
                                            // For vaulted methods: paymentMethodIsSelected is true
                                            // For fresh card entry: paymentMethodIsSelected is false, but type is 'CreditCard'
                                            // For Venmo: type is 'VenmoAccount'
                                            if (
                                                this.get()
                                                    .readyForUserInteraction
                                            ) {
                                                if (
                                                    event.paymentMethodIsSelected
                                                ) {
                                                    // Vaulted payment method selected - tokenize immediately
                                                    this.prepare();
                                                } else if (
                                                    event.type ===
                                                        'CreditCard' ||
                                                    event.type ===
                                                        'VenmoAccount'
                                                ) {
                                                    // Fresh card/Venmo - tokenize after a short delay
                                                    // to ensure the Drop-in UI has settled
                                                    setTimeout(
                                                        () => this.prepare(),
                                                        150
                                                    );
                                                }
                                            }
                                        }
                                    );
                                    dropInInstance?.on(
                                        'noPaymentMethodRequestable',
                                        () => {
                                            this.patchState({
                                                nonce: undefined,
                                                paymentDetails: undefined,
                                                // After clearing, we're ready for real user interactions
                                                readyForUserInteraction: true,
                                            });
                                        }
                                    );

                                    // For anonymous users (no vaulted methods), the Drop-in starts
                                    // with no payment method selected, so clearSelectedPaymentMethod()
                                    // won't trigger noPaymentMethodRequestable. Check if already
                                    // in a non-requestable state and set ready immediately.
                                    if (
                                        !dropInInstance?.isPaymentMethodRequestable()
                                    ) {
                                        this.patchState({
                                            readyForUserInteraction: true,
                                        });
                                    } else {
                                        dropInInstance?.clearSelectedPaymentMethod();
                                    }
                                }
                            );
                        })
                    );
                })
            );
        }
    );

    readonly resetDropInInstance = this.effect((trigger$) => {
        return trigger$.pipe(
            tap(() => this.get().dropInInstance?.clearSelectedPaymentMethod())
        );
    });

    /** Filled in, though Braintree may still be turning it into a payment. */
    hasDetails(): boolean {
        return !!this.get().dropInInstance?.isPaymentMethodRequestable();
    }

    selectPaymentMethod(): Observable<
        | {
              nonce: string;
              deviceData: string;
              paymentDetails: cardPaymentMethodPayload['details'];
              type: string;
          }
        | undefined
    > {
        return this.state$.pipe(
            map(({ nonce, deviceData, paymentDetails, paymentMethodType }) =>
                nonce && deviceData && paymentDetails && paymentMethodType
                    ? {
                          nonce,
                          deviceData,
                          paymentDetails,
                          type: paymentMethodType,
                      }
                    : undefined
            )
        );
    }
}
