// @vitest-environment node
import { beforeAll, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { dbStore } from '../server/db/store.js';

const delivered = new Map<string, string>();
const verifyGoogleIdentity = vi.fn(async (token: string) => {
  switch (token) {
    case 'new-google': return { uid: 'google-new', email: 'google.new@example.test' };
    case 'existing-google': return { uid: 'google-existing', email: 'local@example.test' };
    case 'different-google': return { uid: 'google-different', email: 'local@example.test' };
    default: throw new Error('Unverified token');
  }
});
const app = createApp({
  verifyGoogleIdentity,
  sendPasswordReset: async (email, token) => { delivered.set(email, token); },
});
const profile = {
  fullName: 'RePlate Test User',
  location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 03', lat: 6.91, lng: 79.85 },
  consentAccepted: true,
};
const localPassword = 'Original password 123!';
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Account authentication and recovery', () => {
  beforeAll(() => dbStore.init());

  it('returns an actionable error on both Google entry points when Firebase Admin is unavailable', async () => {
    const appWithoutAdmin = createApp({ verifyGoogleIdentity: null, sendPasswordReset: null });
    const login = await request(appWithoutAdmin).post('/api/auth/google').send({ idToken: 'test' });
    const register = await request(appWithoutAdmin).post('/api/auth/register').send({ ...profile, role: 'donor', idToken: 'test' });
    for (const response of [login, register]) {
      expect(response.status).toBe(503);
      expect(response.body).toMatchObject({
        code: 'FIREBASE_ADMIN_UNAVAILABLE',
        error: expect.stringContaining('Firebase Admin credentials'),
      });
      expect(response.body).not.toHaveProperty('token');
    }
  });

  it('registers a local account, enforces role and invalidates only the logged-out session', async () => {
    const email = 'local@example.test';
    const res = await request(app).post('/api/auth/register').send({ ...profile, role: 'donor', email, password: localPassword });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ role: 'donor', email, verificationStatus: 'pending' });
    const login = await request(app).post('/api/auth/login').send({ email, password: localPassword });
    expect(login.status).toBe(200);
    expect((await request(app).get('/api/admin/overview').set(auth(login.body.token))).status).toBe(403);
    expect((await request(app).post('/api/auth/logout').set(auth(login.body.token))).status).toBe(204);
    expect((await request(app).get('/api/auth/me').set(auth(login.body.token))).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set(auth(res.body.token))).status).toBe(200);
    const attempts = await Promise.all([1, 2].map(() => request(app).post('/api/auth/register').send({
      ...profile, role: 'volunteer', email: 'concurrent@example.test', password: localPassword,
    })));
    expect(attempts.map((attempt) => attempt.status).sort()).toEqual([201, 409]);
  });

  it('rejects unverified tokens, requires consent and uses only the verified Google email', async () => {
    expect((await request(app).post('/api/auth/google').send({ idToken: 'unverified' })).status).toBe(401);
    const first = await request(app).post('/api/auth/google').send({ idToken: 'new-google' });
    expect(first.body.code).toBe('REGISTRATION_REQUIRED');
    const admin = await request(app).post('/api/auth/register').send({ ...profile, role: 'admin', idToken: 'new-google' });
    expect(admin.status).toBe(403);
    expect(admin.body).not.toHaveProperty('token');
    const noConsent = await request(app).post('/api/auth/register').send({ ...profile, role: 'receiver', consentAccepted: false, idToken: 'new-google' });
    expect(noConsent.status).toBe(400);
    const created = await request(app).post('/api/auth/register').send({
      ...profile, role: 'receiver', idToken: 'new-google', email: 'forged@example.test', password: localPassword,
    });
    expect(created.status).toBe(201);
    expect(created.body.user).toMatchObject({ role: 'receiver', email: 'google.new@example.test', emailVerified: true, verificationStatus: 'pending' });
    expect(created.body.user).not.toHaveProperty('firebaseUid');
    expect((await request(app).post('/api/auth/login').send({ email: created.body.user.email, password: localPassword })).status).toBe(401);
    const googleLogin = await request(app).post('/api/auth/google').send({ idToken: 'new-google', role: 'admin' });
    expect(googleLogin.body.user.role).toBe('receiver');
    expect((await request(app).get('/api/auth/me').set(auth('new-google'))).status).toBe(401);
    await dbStore.withLock((db) => {
      db.users.find((user) => user.id === created.body.user.id)!.verificationStatus = 'suspended';
    });
    expect((await request(app).get('/api/auth/me').set(auth(googleLogin.body.token))).status).toBe(401);
    expect((await request(app).post('/api/auth/google').send({ idToken: 'new-google' })).status).toBe(403);
  });

  it('links an existing identity only after password proof and preserves account ownership', async () => {
    await request(app).post('/api/auth/register').send({ ...profile, role: 'donor', email: 'local@example.test', password: localPassword });
    const noProof = await request(app).post('/api/auth/google').send({ idToken: 'existing-google' });
    expect(noProof.body.code).toBe('LINK_PASSWORD_REQUIRED');
    const linked = await request(app).post('/api/auth/google').send({ idToken: 'existing-google', password: localPassword });
    expect(linked.status).toBe(200);
    expect(linked.body.user.role).toBe('donor');
    expect((await request(app).post('/api/auth/google').send({ idToken: 'existing-google' })).body.user.id).toBe(linked.body.user.id);
    expect((await request(app).post('/api/auth/google').send({ idToken: 'different-google', password: localPassword })).status).toBe(403);
  });

  it('sends indistinguishable recovery responses and consumes a reset token atomically', async () => {
    const email = 'recovery@example.test';
    const registered = await request(app).post('/api/auth/register').send({ ...profile, role: 'volunteer', email, password: localPassword });
    const known = await request(app).post('/api/auth/forgot-password').send({ email });
    const unknown = await request(app).post('/api/auth/forgot-password').send({ email: 'missing@example.test' });
    expect(known.status).toBe(202);
    expect(unknown.body).toEqual(known.body);
    await vi.waitFor(() => expect(delivered.get(email)).toMatch(/^[A-Za-z0-9_-]{43}$/));
    const token = delivered.get(email);
    expect(known.text).not.toContain(token);
    const password = 'A different password 456!';
    const updates = await Promise.all([1, 2].map(() => request(app).post('/api/auth/reset-password').send({ token, password })));
    expect(updates.map((update) => update.status).sort()).toEqual([200, 400]);
    expect((await request(app).get('/api/auth/me').set(auth(registered.body.token))).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password: localPassword })).status).toBe(401);
    expect((await request(app).post('/api/auth/login').send({ email, password })).status).toBe(200);
    expect(delivered.has('missing@example.test')).toBe(false);
  });
});
