import crypto from 'node:crypto';
import { serverConfig } from '../config.js';
import { Router, type Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { dbStore, type StoredUserRecord } from '../db/store.js';
import {
  hashPassword,
  readBearerToken,
  requireAuth,
  sessionDigest,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
  type AuthenticatedRequest,
} from '../auth.js';
import { passwordSchema, registerSchema, registrationProfileSchema } from '../../shared/validation.js';
import { FirebaseVerificationUnavailable, missingFirebaseAdmin, type GoogleAuthServices } from '../services/firebaseAuth.js';

export interface AuthServices extends GoogleAuthServices {
  sendPasswordReset: ((email: string, token: string) => Promise<void>) | null;
}

const idTokenSchema = z.string().trim().min(1).max(8192);
const emailSchema = z.string().trim().max(254).email();
const loginPasswordSchema = z.string().min(1).max(128);

function sendGoogleVerificationError(res: Response, error: unknown) {
  if (error instanceof FirebaseVerificationUnavailable) {
    return res.status(503).json({ code: 'FIREBASE_VERIFICATION_UNAVAILABLE', error: error.message });
  }
  return res.status(401).json({ code: 'GOOGLE_TOKEN_INVALID', error: 'Google verification failed. Select a verified Google account and try again.' });
}

export function createAuthRouter({ verifyGoogleIdentity, googleAuthError, sendPasswordReset }: AuthServices) {
  const authRouter = Router();
  const limit = (max: number) => rateLimit({
    windowMs: 15 * 60_000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many attempts. Please try again later.' },
  });
  const loginLimit = limit(25);
  const recoveryLimit = limit(8);

  authRouter.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  authRouter.get('/demo-accounts', async (_req, res) => {
    const result = await dbStore.read((db) => {
      if (serverConfig.nodeEnv === 'production' || !db.systemSettings.demoModeEnabled) return [];
      return db.users
        .filter((u) => u.isDemo)
        .map((u) => ({
          id: u.id,
          email: u.email,
          fullName: u.fullName,
          role: u.role,
          organizationName: u.organizationName,
          city: u.location.city,
          preferredLanguage: u.preferredLanguage,
          verificationStatus: u.verificationStatus,
        }));
    });
    res.json({ demoModeEnabled: result.length > 0, accounts: result });
  });

  authRouter.post('/demo-login', async (req, res) => {
    const schema = z.object({ userId: z.string().min(3) });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid demo user selection' });
      return;
    }

    const state = await dbStore.read((db) => ({
      enabled: db.systemSettings.demoModeEnabled,
      user: db.users.find((u) => u.id === parsed.data.userId && u.isDemo),
    }));

    if (serverConfig.nodeEnv === 'production' || !state.enabled) {
      res.status(403).json({ error: 'Demonstration mode is disabled' });
      return;
    }
    if (!state.user) {
      res.status(404).json({ error: 'Demo account not found' });
      return;
    }
    if (state.user.verificationStatus === 'suspended') {
      res.status(403).json({ error: 'This account has been suspended' });
      return;
    }

    const token = signSessionToken(state.user.id, state.user.role, 24, state.user.sessionVersion);
    await dbStore.appendLog(state.user.id, state.user.role, 'DEMO_LOGIN', 'user', state.user.id, `Signed in via demo account (${state.user.role})`);
    res.json({ token, user: dbStore.sanitizeUser(state.user) });
  });

  authRouter.post('/register', loginLimit, async (req, res) => {
    // Explicitly reject any attempt to self-register as admin
    if (req.body?.role === 'admin') {
      res.status(403).json({ error: 'Self-registration as administrator is prohibited.' });
      return;
    }

    const googleRegistration = req.body?.idToken !== undefined;
    const parsed = (googleRegistration ? registrationProfileSchema.extend({ idToken: idTokenSchema }) : registerSchema).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid registration data',
        issues: parsed.error.issues,
      });
      return;
    }

    const data = parsed.data;
    let email: string;
    let passwordHash: string | undefined;
    let firebaseUid: string | undefined;
    if ('idToken' in data) {
      if (!verifyGoogleIdentity) {
        res.status(503).json({ code: 'FIREBASE_ADMIN_UNAVAILABLE', error: googleAuthError || missingFirebaseAdmin });
        return;
      }
      try {
        ({ email, uid: firebaseUid } = await verifyGoogleIdentity(data.idToken));
      } catch (error) {
        sendGoogleVerificationError(res, error);
        return;
      }
    } else {
      email = data.email.trim().toLowerCase();
      passwordHash = hashPassword(data.password);
    }

    const now = new Date().toISOString();
    const newUser: StoredUserRecord = {
      id: dbStore.generateId('usr'),
      email,
      passwordHash,
      firebaseUid,
      fullName: data.fullName.trim(),
      phone: data.phone?.trim(),
      role: data.role,
      preferredLanguage: data.preferredLanguage,
      verificationStatus: 'pending',
      emailVerified: Boolean(firebaseUid),
      consentAccepted: true,
      organizationName: data.organizationName?.trim(),
      organizationCategory: data.organizationCategory?.trim(),
      contactPerson: data.contactPerson?.trim() || data.fullName.trim(),
      location: data.location,
      volunteerAvailable: data.role === 'volunteer' ? true : undefined,
      accessibility: {
        highContrast: false,
        fontScale: 'normal',
        reducedMotion: false,
      },
      notificationPreferences: {
        inApp: true,
        push: false,
        nearbyFood: true,
        deadlines: true,
      },
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    const created = await dbStore.withLock((db) => {
      if (db.users.some((user) => user.email.toLowerCase() === email || (firebaseUid && user.firebaseUid === firebaseUid))) return false;
      db.users.push(newUser);
      return true;
    });
    if (!created) {
      res.status(409).json({ error: 'An account with this email already exists' });
      return;
    }

    await dbStore.appendLog(newUser.id, newUser.role, 'REGISTER', 'user', newUser.id, `New ${newUser.role} registered`);

    const token = signSessionToken(newUser.id, newUser.role);
    res.status(201).json({
      token,
      user: dbStore.sanitizeUser(newUser),
      verificationNotice: 'Account created. Verification status is pending admin review for full organizational privileges.',
    });
  });

  authRouter.post('/login', loginLimit, async (req, res) => {
    const schema = z.object({
      email: emailSchema,
      password: loginPasswordSchema,
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Email and password are required' });
      return;
    }

    const user = await dbStore.getStoredUserByEmail(parsed.data.email);
    if (!user || (serverConfig.nodeEnv === 'production' && user.isDemo) || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password' });
      return;
    }
    if (user.verificationStatus === 'suspended') {
      res.status(403).json({ error: 'Account suspended. Contact RePlate administration.' });
      return;
    }

    const token = signSessionToken(user.id, user.role, 24, user.sessionVersion);
    await dbStore.appendLog(user.id, user.role, 'LOGIN', 'user', user.id, 'Password login');
    res.json({ token, user: dbStore.sanitizeUser(user) });
  });

  authRouter.post('/google', loginLimit, async (req, res) => {
    if (!verifyGoogleIdentity) {
      res.status(503).json({ code: 'FIREBASE_ADMIN_UNAVAILABLE', error: googleAuthError || missingFirebaseAdmin });
      return;
    }
    const parsed = z.object({ idToken: idTokenSchema, password: loginPasswordSchema.optional() }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'A valid Google sign-in is required.' });
      return;
    }
    let identity: Awaited<ReturnType<NonNullable<AuthServices['verifyGoogleIdentity']>>>;
    try {
      identity = await verifyGoogleIdentity(parsed.data.idToken);
    } catch (error) {
      sendGoogleVerificationError(res, error);
      return;
    }
    const result = await dbStore.withLock((db) => {
      const linked = db.users.find((user) => user.firebaseUid === identity.uid);
      const user = linked ?? db.users.find((item) => item.email.toLowerCase() === identity.email);
      if (!user) return { code: 'REGISTRATION_REQUIRED' };
      if (user.isDemo || user.verificationStatus === 'suspended' ||
          user.email.toLowerCase() !== identity.email || (user.firebaseUid && !linked)) return { code: 'GOOGLE_NOT_ALLOWED' };
      if (!linked) {
        if (!parsed.data.password || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
          return { code: 'LINK_PASSWORD_REQUIRED' };
        }
        user.firebaseUid = identity.uid;
        user.emailVerified = true;
        user.updatedAt = new Date().toISOString();
      }
      return { user };
    });
    if (!result.user) {
      if (result.code === 'REGISTRATION_REQUIRED') {
        res.status(409).json({ code: result.code, error: 'Complete your RePlate registration to continue.' });
      } else if (result.code === 'LINK_PASSWORD_REQUIRED') {
        res.status(409).json({ code: result.code, error: 'Enter your existing RePlate password, then select Google Sign-In again to connect your accounts.' });
      } else {
        res.status(403).json({ error: 'Google Sign-In is unavailable for this account. Use your RePlate password or contact support.' });
      }
      return;
    }
    const { user } = result;
    await dbStore.appendLog(user.id, user.role, 'LOGIN', 'user', user.id, 'Google login');
    res.json({ token: signSessionToken(user.id, user.role, 24, user.sessionVersion), user: dbStore.sanitizeUser(user) });
  });

  authRouter.post('/logout', requireAuth, async (req: AuthenticatedRequest, res) => {
    const token = readBearerToken(req.headers.authorization);
    const session = verifySessionToken(token)!;
    await dbStore.withLock((db) => {
      const user = db.users.find((item) => item.id === session.uid);
      if (user && user.sessionVersion === session.version) {
        user.revokedSessions = Object.fromEntries(Object.entries(user.revokedSessions ?? {}).filter(([, expiry]) => expiry > Date.now()));
        user.revokedSessions[sessionDigest(token)] = session.exp;
      }
    });
    res.status(204).end();
  });

  const resetLifetime = 30 * 60_000;
  authRouter.post('/forgot-password', recoveryLimit, (req, res) => {
    const schema = z.object({ email: emailSchema });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Valid email is required' });
      return;
    }
    if (!sendPasswordReset) {
      res.status(503).json({ error: 'Password reset is currently unavailable. Contact RePlate support for account help.' });
      return;
    }
    res.status(202).json({ message: 'If an eligible RePlate account uses this address, a reset link will be sent. If you registered with Google, use Google Sign-In.' });
    const email = parsed.data.email.toLowerCase();
    const token = crypto.randomBytes(32).toString('base64url');
    const digest = sessionDigest(token);
    void (async () => {
      const userId = await dbStore.withLock((db) => {
        const user = db.users.find((item) => item.email.toLowerCase() === email);
        const now = Date.now();
        if (!user?.passwordHash || user.isDemo || user.verificationStatus === 'suspended' ||
            (user.passwordReset && user.passwordReset.expiresAt > now + resetLifetime - 120_000)) return null;
        user.passwordReset = { digest, expiresAt: now + resetLifetime };
        return user.id;
      });
      if (!userId) return;
      try {
        await sendPasswordReset(email, token);
      } catch {
        await dbStore.withLock((db) => {
          const user = db.users.find((item) => item.id === userId);
          if (user?.passwordReset?.digest === digest) delete user.passwordReset;
        });
        console.error('Password reset email could not be sent.');
      }
    })().catch(() => console.error('Password reset request could not be processed.'));
  });

  authRouter.post('/reset-password', recoveryLimit, async (req, res) => {
    const parsed = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/), password: passwordSchema }).safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid reset request.' });
      return;
    }
    const digest = sessionDigest(parsed.data.token);
    const updated = await dbStore.withLock((db) => {
      const user = db.users.find((item) => item.passwordReset?.digest === digest);
      if (!user?.passwordReset || user.passwordReset.expiresAt <= Date.now() || user.isDemo ||
          user.verificationStatus === 'suspended' || !user.passwordHash) return false;
      user.passwordHash = hashPassword(parsed.data.password);
      user.sessionVersion = crypto.randomUUID();
      user.emailVerified = true;
      user.updatedAt = new Date().toISOString();
      delete user.passwordReset;
      delete user.revokedSessions;
      return true;
    });
    if (!updated) {
      res.status(400).json({ error: 'This reset link is invalid or has expired. Request a new link.' });
      return;
    }
    res.json({ message: 'Password updated. You can now sign in.' });
  });

  authRouter.get('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  authRouter.patch('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      fullName: z.string().min(2).max(120).optional(),
      phone: z.string().max(25).optional(),
      preferredLanguage: z.enum(['en', 'ta', 'si']).optional(),
      organizationName: z.string().max(150).optional(),
      organizationCategory: z.string().max(100).optional(),
      capacityPortions: z.number().int().positive().max(10000).optional(),
      dietaryPreferences: z.array(z.string()).optional(),
      allergensToAvoid: z.array(z.string()).optional(),
      vehicleType: z.enum(['bicycle', 'motorcycle', 'three_wheeler', 'car', 'van']).optional(),
      volunteerAvailable: z.boolean().optional(),
      location: z
        .object({
          city: z.string().min(2),
          district: z.string().min(2),
          generalArea: z.string().min(2),
          exactAddress: z.string().optional(),
          lat: z.number(),
          lng: z.number(),
        })
        .optional(),
      accessibility: z
        .object({
          highContrast: z.boolean(),
          fontScale: z.enum(['normal', 'large', 'xlarge']),
          reducedMotion: z.boolean(),
        })
        .optional(),
      notificationPreferences: z
        .object({
          inApp: z.boolean(),
          push: z.boolean(),
          nearbyFood: z.boolean(),
          deadlines: z.boolean(),
        })
        .optional(),
    });

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile update payload' });
      return;
    }

    const updated = await dbStore.withLock((db) => {
      const idx = db.users.findIndex((u) => u.id === req.user!.id);
      if (idx === -1) return null;
      const current = db.users[idx];
      db.users[idx] = {
        ...current,
        ...parsed.data,
        role: current.role, // Role cannot be self-elevated
        verificationStatus: current.verificationStatus,
        updatedAt: new Date().toISOString(),
      } as StoredUserRecord;
      return dbStore.sanitizeUser(db.users[idx]);
    });

    res.json({ user: updated });
  });

  authRouter.delete('/me', requireAuth, async (req: AuthenticatedRequest, res) => {
    const uid = req.user!.id;
    await dbStore.withLock((db) => {
      db.users = db.users.filter((u) => u.id !== uid);
      db.notifications = db.notifications.filter((n) => n.userId !== uid);
    });
    await dbStore.appendLog(uid, req.user!.role, 'DELETE_ACCOUNT', 'user', uid, 'User deleted their own account');
    res.json({ ok: true });
  });

  return authRouter;
}
