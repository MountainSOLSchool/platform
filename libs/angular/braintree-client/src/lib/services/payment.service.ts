import { inject, Injectable } from '@angular/core';
import { requestOrThrow } from '@sol/angular/request';
import { UserService } from '@sol/auth/user';
import { FirebaseFunctionsService } from '@sol/firebase/functions-api';
import { filter, Observable, switchMap } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class PaymentService {
    private readonly functions = inject(FirebaseFunctionsService);
    private readonly user = inject(UserService).getUser();

    /** Fails when there's no token to be had, instead of waiting forever. */
    getToken(anonymous = false): Observable<string> {
        return this.user.pipe(
            filter((user) => anonymous || !!user),
            switchMap(() =>
                requestOrThrow<string>(this.functions, 'paymentToken', {
                    anonymous,
                })
            )
        );
    }
}
