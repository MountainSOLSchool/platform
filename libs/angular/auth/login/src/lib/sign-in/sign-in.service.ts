import { DOCUMENT, inject, Injectable } from '@angular/core';
import { FIRE_AUTH } from '@sol/angular/firebase/adapter';
import { UsageCountService } from '@sol/angular/usage-counts';
import { getAdditionalUserInfo, UserCredential } from 'firebase/auth';

const EMAIL_KEY = 'sol-enroll-sign-in-email';

export interface SignedIn {
    email: string;
    /** True when this sign-in created the account a moment ago. */
    isNewAccount: boolean;
}

/** Google, emailed links and existing passwords, everywhere people sign in. */
@Injectable({ providedIn: 'root' })
export class SignInService {
    private readonly auth = inject(FIRE_AUTH);
    private readonly document = inject(DOCUMENT);
    private readonly usageCounts = inject(UsageCountService);

    private latest?: UserCredential;

    async withGoogle(): Promise<SignedIn> {
        return this.finish('google', await this.auth.signInWithGoogle());
    }

    async withPassword(email: string, password: string): Promise<SignedIn> {
        return this.finish(
            'password',
            await this.auth.signInWithEmailAndPassword(email, password)
        );
    }

    /** `path` is a page of ours that shows `FinishSignInFormComponent`. */
    async emailLink(email: string, path: string): Promise<void> {
        await this.auth.sendSignInLinkToEmail(email, {
            url: `${this.document.location.origin}${path}`,
            handleCodeInApp: true,
        });
        // So the link doesn't have to ask again when it opens in this browser.
        // Forgotten as soon as it's used.
        this.remember(email);
        this.count('link-sent');
    }

    isEmailLink(): boolean {
        return this.auth.isSignInWithEmailLink(this.document.location.href);
    }

    rememberedEmail(): string | undefined {
        try {
            return localStorage.getItem(EMAIL_KEY) ?? undefined;
        } catch {
            return undefined;
        }
    }

    async withEmailLink(email: string): Promise<SignedIn> {
        const credential = await this.auth.signInWithEmailLink(
            email,
            this.document.location.href
        );
        this.forget();
        return this.finish('link', credential);
    }

    async connectGoogle(): Promise<void> {
        await this.auth.connectGoogle();
        this.count('google-connected');
    }

    /** Also gives a password to someone who has none. */
    emailPasswordLink(email: string): Promise<void> {
        return this.auth.sendPasswordResetEmail(email);
    }

    signOut(): Promise<void> {
        return this.auth.signOut();
    }

    /**
     * Undo an account made by mistake, when a parent signed in with a different
     * email than last time. Only ever removes the account the latest sign-in
     * created; anything else is just signed out.
     */
    async discardNewAccount(): Promise<void> {
        const latest = this.latest;
        this.latest = undefined;
        if (latest && getAdditionalUserInfo(latest)?.isNewUser) {
            await latest.user.delete();
        } else {
            await this.signOut();
        }
    }

    private finish(method: string, credential: UserCredential): SignedIn {
        this.latest = credential;
        this.count(`signed-in-${method}`);
        return {
            email: credential.user.email ?? '',
            isNewAccount: !!getAdditionalUserInfo(credential)?.isNewUser,
        };
    }

    /** The new enrollment is counted on its own. */
    private count(event: string): void {
        const { pathname } = this.document.location;
        const page = pathname.startsWith('/enroll') ? 'enroll' : 'portal';
        this.usageCounts.countEvent(`${page}-${event}`);
    }

    private remember(email: string): void {
        try {
            localStorage.setItem(EMAIL_KEY, email);
        } catch {
            // The link will ask for the email instead.
        }
    }

    private forget(): void {
        try {
            localStorage.removeItem(EMAIL_KEY);
        } catch {
            // Nothing was stored.
        }
    }
}
