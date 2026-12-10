// @vitest-environment node
import { afterEach, describe, expect, it, vi } from 'vitest';
import { serverConfig } from '../server/config.js';
import { configureGoogleAuth, FirebaseVerificationUnavailable } from '../server/services/firebaseAuth.js';
import { createPasswordResetSender } from '../server/services/resetEmail.js';

const { verifyIdToken } = vi.hoisted(() => ({ verifyIdToken: vi.fn() }));
vi.mock('firebase-admin/app', () => ({ initializeApp: vi.fn(), cert: vi.fn() }));
vi.mock('firebase-admin/auth', () => ({ getAuth: () => ({ verifyIdToken }) }));
const defaultConfig = { ...serverConfig };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  verifyIdToken.mockReset();
  Object.assign(serverConfig, defaultConfig);
});

describe('Authentication provider adapters', () => {
  it('requires revocation checking, Google sign-in and a verified email', async () => {
    serverConfig.firebaseConfigured = true;
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', serverConfig.firebaseProjectId);
    const verify = configureGoogleAuth().verifyGoogleIdentity!;
    const claims = { uid: 'test-user', email: 'Test@Example.test', email_verified: true, firebase: { sign_in_provider: 'google.com' } };
    verifyIdToken.mockResolvedValueOnce(claims)
      .mockResolvedValueOnce({ ...claims, email_verified: false })
      .mockResolvedValueOnce({ ...claims, firebase: { sign_in_provider: 'password' } });
    await expect(verify('valid-firebase-token')).resolves.toEqual({ uid: 'test-user', email: 'test@example.test' });
    expect(verifyIdToken).toHaveBeenCalledWith('valid-firebase-token', true);
    await expect(verify('unverified-email')).rejects.toThrow('Verified Google identity required');
    await expect(verify('unrelated-provider')).rejects.toThrow('Verified Google identity required');
    verifyIdToken.mockRejectedValueOnce({ code: 'auth/insufficient-permission', message: 'PRIVATE_PROVIDER_DETAILS' });
    await expect(verify('unavailable')).rejects.toThrow(FirebaseVerificationUnavailable);
  });

  it('reports missing Admin setup and rejects a different Web project before accepting any tokens', () => {
    serverConfig.firebaseConfigured = false;
    expect(configureGoogleAuth()).toMatchObject({ verifyGoogleIdentity: null, googleAuthError: expect.stringContaining('Firebase Admin credentials') });
    Object.assign(serverConfig, { firebaseConfigured: true, firebaseProjectId: 'admin-project' });
    vi.stubEnv('VITE_FIREBASE_PROJECT_ID', 'different-web-project');
    expect(configureGoogleAuth()).toMatchObject({ verifyGoogleIdentity: null, googleAuthError: expect.stringContaining('same project') });
  });

  it('uses the configured HTTPS origin and puts the reset token in the link fragment', async () => {
    Object.assign(serverConfig, {
      nodeEnv: 'production',
      publicOrigin: 'https://replate.example.test',
      resetEmailApiKey: 'test-server-key',
      resetEmailFrom: 'RePlate <accounts@example.test>',
    });
    const mockFetch = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal('fetch', mockFetch);
    await createPasswordResetSender()!('receiver@example.test', 'synthetic-token');
    const [endpoint, options] = mockFetch.mock.calls[0];
    expect(endpoint).toBe('https://api.resend.com/emails');
    expect(new Headers(options?.headers).get('Authorization')).toBe('Bearer test-server-key');
    expect(JSON.parse(String(options?.body))).toMatchObject({
      to: ['receiver@example.test'],
      text: expect.stringContaining('https://replate.example.test/reset-password#token=synthetic-token'),
    });
    serverConfig.publicOrigin = 'http://replate.example.test';
    expect(createPasswordResetSender()).toBeNull();
  });
});
