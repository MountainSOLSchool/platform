import { FirebaseOptions } from '@firebase/app';

export const solFirebaseConfig: FirebaseOptions = {
    apiKey: 'AIzaSyBxv66X_Ye4MXI5lt8Sjc1xz88rdWJJ0ho',
    // Shown while signing in with Google. Its /__/auth/handler address must be
    // an authorized redirect URI of the project's OAuth web client.
    authDomain: 'enrollment.mountainsol.org',
    projectId: 'mountain-sol-platform',
    storageBucket: 'mountain-sol-platform.appspot.com',
    messagingSenderId: '319228048592',
    appId: '1:319228048592:web:2d418795ca948ba2665ad5',
    measurementId: 'G-QN03ENCDDC',
};

// The reCAPTCHA Enterprise site key App Check uses. Public, like the apiKey.
// While it's empty App Check doesn't start and calls carry no token.
export const appCheckSiteKey = '6LclbE0uAAAAAEnxhgBrNRmYC0bHhJZ2aiYyEN0e';

// From the Google Pay & Wallet Console. Public, like the apiKey. While it's
// empty, Google Pay only shows where Braintree is in its sandbox.
export const googlePayMerchantId = '' as string;
