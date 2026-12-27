import { Injector, runInInjectionContext } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { TestBed } from '@angular/core/testing';
import { FIRE_CONFIG_INSTANCE } from '@sol/angular/firebase/adapter';
import { FirebaseRemoteConfigService } from '@sol/firebase/remote-config-api';
import { shouldShowEventsStep } from './should-show-events-step';

describe('shouldShowEventsStep', () => {
    async function readWith(fetchAndActivate: () => Promise<boolean>) {
        jest.spyOn(console, 'log').mockImplementation();
        TestBed.configureTestingModule({
            providers: [
                {
                    provide: FIRE_CONFIG_INSTANCE,
                    useValue: {
                        fetchAndActivate,
                        getValue: () => ({ asBoolean: () => true }),
                    },
                },
            ],
        });
        const remoteConfig = TestBed.inject(FirebaseRemoteConfigService);
        const resource = runInInjectionContext(TestBed.inject(Injector), () =>
            rxResource({ stream: () => shouldShowEventsStep(remoteConfig) })
        );
        TestBed.tick();
        await new Promise((resolve) => setTimeout(resolve));
        return resource.value();
    }

    it('follows Remote Config', async () => {
        expect(await readWith(async () => true)).toBe(true);
    });

    it('is no when Remote Config is blocked', async () => {
        expect(await readWith(() => Promise.reject(new Error('blocked')))).toBe(
            false
        );
    });
});
