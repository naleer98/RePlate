import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { serverConfig } from './config.js';
import type { UserProfile, UserRole } from '../shared/types.js';
import { dbStore } from './db/store.js';

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

interface TokenPayload {
  uid: string;
  role: UserRole;
  exp: number;
  version?: string;
  jti?: string;
}

export function signSessionToken(uid: string, role: UserRole, ttlHours = 24, version?: string): string {
  const payload: TokenPayload = {
    uid,
    role,
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
    version,
    jti: crypto.randomUUID(),
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', serverConfig.sessionSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', serverConfig.sessionSecret)
    .update(encoded)
    .digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
    if (!parsed.uid || !parsed.role || !Number.isFinite(parsed.exp) || parsed.exp <= Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

export interface AuthenticatedRequest extends Request {
  user?: UserProfile;
}

export function sessionDigest(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function readBearerToken(authHeader?: string) {
  return authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
}

async function resolveUserFromAuthHeader(authHeader?: string): Promise<UserProfile | null> {
  const token = readBearerToken(authHeader);
  const session = token && verifySessionToken(token);
  if (!session) return null;
  return dbStore.read((db) => {
    const user = db.users.find((item) => item.id === session.uid);
    if (!user || user.role !== session.role || user.verificationStatus === 'suspended' || (serverConfig.nodeEnv === 'production' && user.isDemo) ||
        user.sessionVersion !== session.version || user.revokedSessions?.[sessionDigest(token)]) return null;
    return dbStore.sanitizeUser(user);
  });
}

export async function optionalAuth(
  req: AuthenticatedRequest,
  _res: Response,
  next: NextFunction
): Promise<void> {
  req.user = (await resolveUserFromAuthHeader(req.headers.authorization)) || undefined;
  next();
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const user = await resolveUserFromAuthHeader(req.headers.authorization);
  if (!user) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }
  req.user = user;
  next();
}

export function requireRole(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'You do not have permission to perform this action' });
      return;
    }
    next();
  };
}
