import { provideStoreDevtools } from '@ngrx/store-devtools';

export const environment = {
    production: false,
    remoteFunctions: false,
    useEmulators: false,
    usageCountUrl: '',
    /** Only here, so they're left out of what families download. */
    devProviders: [provideStoreDevtools({ maxAge: 50 })],
};
