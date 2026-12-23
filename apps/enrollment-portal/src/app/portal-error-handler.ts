import { ErrorHandler, inject, Injectable, Injector } from '@angular/core';
import { ErrorReportService } from '@sol/angular/error-reports';
import { isLoadingAfterRelease } from './load-after-release';

@Injectable()
export class PortalErrorHandler extends ErrorHandler {
    private readonly injector = inject(Injector);

    override handleError(error: unknown): void {
        super.handleError(error);
        if (isLoadingAfterRelease()) return;
        try {
            // Looked up late: the router needs an error handler to be created.
            this.injector.get(ErrorReportService).report(error);
        } catch {
            // Too early in startup, or already closing. The console has it.
        }
    }
}
