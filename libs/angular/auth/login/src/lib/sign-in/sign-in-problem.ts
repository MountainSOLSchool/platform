const PROBLEMS: Record<string, string> = {
    'auth/account-exists-with-different-credential':
        'You already have an account with this email. Sign in with an emailed link or your password first, then connect Google.',
    'auth/credential-already-in-use':
        'That Google account already belongs to another Mountain SOL account.',
    'auth/email-already-in-use':
        'That Google account already belongs to another Mountain SOL account.',
    'auth/expired-action-code':
        'This link has expired or was already used. Get a new one below.',
    'auth/invalid-action-code':
        'This link has expired or was already used. Get a new one below.',
    'auth/invalid-credential':
        "That email and password don't match. Try again, or email yourself a link instead.",
    'auth/invalid-email':
        "That isn't the email we sent the link to. Check it and try again.",
    'auth/network-request-failed':
        "We couldn't connect. Check your internet and try again.",
    'auth/popup-blocked':
        'Your browser blocked the Google window. Allow pop-ups for this site, or use an emailed link.',
    'auth/too-many-requests':
        'Too many tries. Wait a few minutes, then try again.',
    'auth/user-disabled':
        'This account is turned off. Email info@mountainsol.org for help.',
};
PROBLEMS['auth/user-not-found'] = PROBLEMS['auth/invalid-credential'];
PROBLEMS['auth/wrong-password'] = PROBLEMS['auth/invalid-credential'];

/** Closing the Google window is a choice, not a problem. */
const CHOICES = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

/** What to tell a parent, or nothing if they changed their mind. */
export function describeProblem(error: unknown): string | undefined {
    const code = (error as { code?: unknown } | null)?.code;
    if (typeof code === 'string') {
        if (CHOICES.includes(code)) return undefined;
        if (PROBLEMS[code]) return PROBLEMS[code];
    }
    return "That didn't work. Try again, or email info@mountainsol.org for help.";
}
