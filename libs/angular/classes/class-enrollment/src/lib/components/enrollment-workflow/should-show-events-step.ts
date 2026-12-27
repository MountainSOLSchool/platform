import { FirebaseRemoteConfigService } from '@sol/firebase/remote-config-api';
import { RequestedOperatorsUtility } from '@sol/angular/request';
import { defaultIfEmpty, map, Observable } from 'rxjs';

/** No when Remote Config can't be reached, as with some ad blockers. */
export const shouldShowEventsStep = (
    remoteConfig: Pick<FirebaseRemoteConfigService, 'getValue'>
): Observable<boolean> =>
    remoteConfig.getValue('show_events_step').pipe(
        RequestedOperatorsUtility.ignoreAllStatesButLoaded(),
        map((value) => value.asBoolean()),
        defaultIfEmpty(false)
    );
