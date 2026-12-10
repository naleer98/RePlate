import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { serverConfig } from '../config.js';

export interface GoogleAuthServices {
  verifyGoogleIdentity: ((token: string) => Promise<{ uid: string; email: string }>) | null;
  googleAuthError?: string;
}

export const missingFirebaseAdmin = 'Google Sign-In requires Firebase Admin credentials on the RePlate server.';

export class FirebaseVerificationUnavailable extends Error {}

export function configureGoogleAuth(): GoogleAuthServices {
  if (!serverConfig.firebaseConfigured) {
    return { verifyGoogleIdentity: null, googleAuthError: missingFirebaseAdmin };
  }
  const webProject = process.env.VITE_FIREBASE_PROJECT_ID?.trim();
  if (webProject && webProject !== serverConfig.firebaseProjectId) {
    return { verifyGoogleIdentity: null, googleAuthError: 'The Firebase Web and Admin configurations must belong to the same project.' };
  }
  if (serverConfig.nodeEnv === 'production' && process.env.FIREBASE_AUTH_EMULATOR_HOST) {
    return { verifyGoogleIdentity: null, googleAuthError: 'Google Sign-In requires the live Firebase project on the production server.' };
  }
  try {
    const app = initializeApp({
      projectId: serverConfig.firebaseProjectId,
      credential: cert({
        projectId: serverConfig.firebaseProjectId,
        clientEmail: serverConfig.firebaseClientEmail,
        privateKey: serverConfig.firebasePrivateKey,
      }),
    }, 'replate-google-auth');
    const auth = getAuth(app);
    return { verifyGoogleIdentity: async (token: string) => {
      const claims = await auth.verifyIdToken(token, true).catch((error: unknown) => {
        const code = error && typeof error === 'object' && 'code' in error ? error.code : undefined;
        if (code === 'auth/insufficient-permission' || code === 'auth/invalid-credential' || code === 'app/invalid-credential') {
          throw new FirebaseVerificationUnavailable('Firebase Admin could not verify the account. Check the server service account and its Firebase Authentication permissions.');
        }
        if (code === 'auth/internal-error' || code === 'app/network-error') {
          throw new FirebaseVerificationUnavailable('RePlate could not reach Firebase to verify your account. Please try again.');
        }
        throw error;
      });
      if (claims.firebase.sign_in_provider !== 'google.com' || !claims.email_verified || !claims.email) {
        throw new Error('Verified Google identity required.');
      }
      return { uid: claims.uid, email: claims.email.trim().toLowerCase() };
    } };
  } catch {
    console.error('Firebase Admin initialization failed. Check the service account configuration.');
    return { verifyGoogleIdentity: null, googleAuthError: 'Firebase Admin could not initialize. Check the RePlate server service account configuration.' };
  }
}
