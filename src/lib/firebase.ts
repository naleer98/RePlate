import { initializeApp } from 'firebase/app';
import { browserPopupRedirectResolver, inMemoryPersistence, initializeAuth, GoogleAuthProvider, signInWithPopup, signOut, type Auth } from 'firebase/auth';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

const requiredWebConfig = [
  ['VITE_FIREBASE_API_KEY', firebaseConfig.apiKey],
  ['VITE_FIREBASE_AUTH_DOMAIN', firebaseConfig.authDomain],
  ['VITE_FIREBASE_PROJECT_ID', firebaseConfig.projectId],
];
const missingWebConfig = requiredWebConfig.filter(([, value]) => !value?.trim()).map(([name]) => name);
export const firebaseWebConfigError = missingWebConfig.length
  ? `Google Sign-In needs Firebase Web configuration. Set ${missingWebConfig.join(', ')} and restart or rebuild RePlate.`
  : null;

let auth: Auth | null = null;

export interface GoogleRegistration {
  idToken: string;
  email: string;
  displayName: string | null;
}

export async function signInWithGoogleFirebase(): Promise<GoogleRegistration> {
  if (firebaseWebConfigError) throw new Error(firebaseWebConfigError);
  auth ??= initializeAuth(initializeApp(firebaseConfig), {
    persistence: inMemoryPersistence,
    popupRedirectResolver: browserPopupRedirectResolver,
  });
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const { user } = await signInWithPopup(auth, provider);
  try {
    if (!user.email) throw Object.assign(new Error('Google account email is missing.'), { code: 'auth/missing-email' });
    return { idToken: await user.getIdToken(), email: user.email, displayName: user.displayName };
  } finally {
    await signOut(auth);
  }
}

export function googlePopupErrorMessage(error: unknown): string {
  const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  switch (code) {
    case 'auth/unauthorized-domain':
      return 'This hostname is not authorized for Firebase Sign-In. Add it to Firebase Authentication’s Authorized domains.';
    case 'auth/operation-not-allowed':
      return 'Google is disabled in Firebase Authentication. Enable Google under Sign-in method.';
    case 'auth/invalid-api-key':
    case 'auth/api-key-not-valid':
    case 'auth/invalid-auth-domain':
    case 'auth/configuration-not-found':
      return 'Check that the Firebase Web API key, project ID, and auth domain come from the same Web app.';
    case 'auth/popup-blocked':
      return 'Your browser blocked Google Sign-In. Allow popups for RePlate and try again.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google Sign-In was cancelled. Select Continue with Google to try again.';
    case 'auth/network-request-failed':
      return 'Could not connect to Google. Check your connection and try again.';
    case 'auth/missing-email':
      return 'Choose a Google account with an email address.';
    default:
      return 'Google Sign-In could not finish. Try again or use your RePlate email and password.';
  }
}
