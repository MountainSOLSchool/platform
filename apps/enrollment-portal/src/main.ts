import {
    provideHttpClient,
    withInterceptors,
    withXhr,
} from '@angular/common/http';
import {
    enableProdMode,
    ErrorHandler,
    importProvidersFrom,
    inject,
    provideAppInitializer,
    provideBrowserGlobalErrorListeners,
    provideZoneChangeDetection,
} from '@angular/core';
import { bootstrapApplication, BrowserModule } from '@angular/platform-browser';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideStore } from '@ngrx/store';
import { authInterceptor } from '@sol/auth/interceptor';
import { USE_REMOTE_FUNCTIONS } from '@sol/firebase/functions-api';
import { appRoutes } from './app/app-routes';
import { AppComponent } from './app/app.component';
import { loadAfterRelease } from './app/load-after-release';
import { PortalErrorHandler } from './app/portal-error-handler';
import { environment } from './environments/environment';
import {
    provideFirebase,
    provideFireAuth,
    provideFireConfig,
    provideFireFunctions,
} from '@sol/angular/firebase/adapter';
import { REPORT_ERRORS } from '@sol/angular/error-reports';
import { USAGE_COUNT_URL, UsageCountService } from '@sol/angular/usage-counts';
import { provideMarkdown } from 'ngx-markdown';
import { getSolApp, startAppCheck } from '@sol/ts/firebase/firebase-config';

if (environment.production) {
    enableProdMode();
}

const getPortalApp = () => {
    const app = getSolApp();
    // Only deployed functions check for tokens.
    if (environment.production) {
        startAppCheck(app);
    }
    return app;
};

bootstrapApplication(AppComponent, {
    providers: [
        provideZoneChangeDetection(),
        importProvidersFrom(BrowserModule),
        provideAnimations(),
        ...environment.devProviders,
        // Errors outside Angular reach the error handler too.
        provideBrowserGlobalErrorListeners(),
        { provide: ErrorHandler, useClass: PortalErrorHandler },
        { provide: REPORT_ERRORS, useValue: environment.production },
        provideFirebase(getPortalApp, {
            authEmulatorUrl: environment.useEmulators
                ? 'http://localhost:9099'
                : undefined,
        }),
        provideFireAuth(),
        provideFireFunctions(),
        provideFireConfig(),
        provideHttpClient(withXhr(), withInterceptors([authInterceptor])),
        provideStore(),
        provideEffects(),
        provideRouter(appRoutes, withNavigationErrorHandler(loadAfterRelease)),
        provideMarkdown(),
        { provide: USAGE_COUNT_URL, useValue: environment.usageCountUrl },
        provideAppInitializer(() => inject(UsageCountService).countPages()),
        {
            provide: USE_REMOTE_FUNCTIONS,
            useValue: environment.remoteFunctions,
        },
    ],
});
