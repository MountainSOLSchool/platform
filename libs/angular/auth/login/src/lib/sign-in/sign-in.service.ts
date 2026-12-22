import { DOCUMENT, inject, Injectable } from '@angular/core';
import { FIRE_AUTH } from '@sol/angular/firebase/adapter';
import { UsageCountService } from '@sol/angular/usage-counts';
import { getAdditionalUserInfo, UserCredential } from 'firebase/auth';

const EMAIL_KEY = 'sol-enroll-sign-in-email';
/** The email of an account that was just created and not yet confirmed. */
const NEW_ACCOUNT_KEY = 'sol-sign-in-new-account';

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
        this.remember(EMAIL_KEY, email);
        this.count('link-sent');
    }

    isEmailLink(): boolean {
        return this.auth.isSignInWithEmailLink(this.document.location.href);
    }

    rememberedEmail(): string | undefined {
        return this.recall(EMAIL_KEY);
    }

    /**
     * Set until the parent says this is their first time. Every tab of this
     * browser sees it, so carrying on in another one still asks.
     */
    unconfirmedNewAccount(): string | undefined {
        return this.recall(NEW_ACCOUNT_KEY);
    }

    confirmNewAccount(): void {
        this.forget(NEW_ACCOUNT_KEY);
    }

    async withEmailLink(email: string): Promise<SignedIn> {
        const credential = await this.auth.signInWithEmailLink(
            email,
            this.document.location.href
        );
        this.forget(EMAIL_KEY);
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
        this.forget(NEW_ACCOUNT_KEY);
    }

    private finish(method: string, credential: UserCredential): SignedIn {
        this.latest = credential;
        this.count(`signed-in-${method}`);
        const email = credential.user.email ?? '';
        const isNewAccount = !!getAdditionalUserInfo(credential)?.isNewUser;
        if (isNewAccount) this.remember(NEW_ACCOUNT_KEY, email);
        else this.forget(NEW_ACCOUNT_KEY);
        return { email, isNewAccount };
    }

    /** The new enrollment is counted on its own. Update this if it moves. */
    private count(event: string): void {
        const { pathname } = this.document.location;
        const page = pathname.startsWith('/enroll') ? 'enroll' : 'portal';
        this.usageCounts.countEvent(`${page}-${event}`);
    }

    private recall(key: string): string | undefined {
        try {
            return localStorage.getItem(key) ?? undefined;
        } catch {
            return undefined;
        }
    }

    private remember(key: string, email: string): void {
        try {
            localStorage.setItem(key, email);
        } catch {
            // The link will ask for the email instead.
        }
    }

    private forget(key: string): void {
        try {
            localStorage.removeItem(key);
        } catch {
            // Nothing was stored.
        }
    }
}
