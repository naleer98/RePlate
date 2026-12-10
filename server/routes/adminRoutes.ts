import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { dbStore } from '../db/store.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../auth.js';
import { serverConfig } from '../config.js';
import { getGeminiVerificationState } from '../services/gemini.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/overview', async (_req, res) => {
  const gemini = getGeminiVerificationState();
  const overview = await dbStore.read((db) => ({
    totalUsers: db.users.length,
    totalDonors: db.users.filter((u) => u.role === 'donor').length,
    totalReceivers: db.users.filter((u) => u.role === 'receiver').length,
    totalVolunteers: db.users.filter((u) => u.role === 'volunteer').length,
    pendingVerifications: db.users.filter((u) => u.verificationStatus === 'pending').length,
    activeDonations: db.donations.filter((d) => ['active', 'partially_allocated'].includes(d.status)).length,
    pendingRequests: db.donationRequests.filter((r) => r.status === 'pending').length,
    completedDeliveries: db.deliveries.filter((d) => ['delivered', 'receipt_confirmed'].includes(d.status)).length,
    openSafetyReports: db.safetyReports.filter((s) => ['open', 'under_review'].includes(s.status)).length,
    aiStatus: {
      geminiConfigured: gemini.configured,
      geminiVerified: gemini.verified,
      geminiErrorCode: gemini.errorCode,
      recentCalls: db.aiAnalysis.length,
    },
  }));
  res.json(overview);
});

adminRouter.get('/users', async (_req, res) => {
  const users = await dbStore.read((db) => db.users.map((u) => dbStore.sanitizeUser(u)));
  res.json({ users });
});

adminRouter.patch('/users/:id', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    verificationStatus: z.enum(['pending', 'verified', 'rejected', 'suspended']).optional(),
    role: z.enum(['donor', 'receiver', 'volunteer', 'admin']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid user update' });
    return;
  }

  const updated = await dbStore.withLock((db) => {
    const u = db.users.find((item) => item.id === id);
    if (!u) return null;
    if ((parsed.data.role && parsed.data.role !== u.role) || parsed.data.verificationStatus === 'suspended') {
      u.sessionVersion = randomUUID();
      delete u.revokedSessions;
    }
    if (parsed.data.verificationStatus) u.verificationStatus = parsed.data.verificationStatus;
    if (parsed.data.role) u.role = parsed.data.role;
    u.updatedAt = new Date().toISOString();
    return dbStore.sanitizeUser(u);
  });

  if (!updated) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  await dbStore.appendLog(
    req.user!.id,
    'admin',
    'ADMIN_UPDATE_USER',
    'user',
    id,
    JSON.stringify(parsed.data)
  );
  res.json({ user: updated });
});

adminRouter.get('/safety-reports', async (_req, res) => {
  const reports = await dbStore.read((db) => db.safetyReports);
  res.json({ reports });
});

adminRouter.patch('/safety-reports/:id', async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    status: z.enum(['open', 'under_review', 'resolved', 'dismissed']),
    adminNotes: z.string().max(1000).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid safety report update' });
    return;
  }

  const report = await dbStore.withLock((db) => {
    const item = db.safetyReports.find((r) => r.id === id);
    if (!item) return null;
    item.status = parsed.data.status;
    if (parsed.data.adminNotes !== undefined) item.adminNotes = parsed.data.adminNotes;
    item.updatedAt = new Date().toISOString();
    return item;
  });

  if (!report) {
    res.status(404).json({ error: 'Report not found' });
    return;
  }
  await dbStore.appendLog(req.user!.id, 'admin', 'UPDATE_SAFETY_REPORT', 'safetyReport', id, `Status -> ${parsed.data.status}`);
  res.json({ report });
});

adminRouter.get('/audit-logs', async (_req, res) => {
  const logs = await dbStore.read((db) => db.activityLogs);
  res.json({ logs });
});

adminRouter.get('/ai-activity', async (_req, res) => {
  const records = await dbStore.read((db) => db.aiAnalysis);
  res.json({ records, geminiConfigured: serverConfig.geminiConfigured });
});

adminRouter.get('/settings', async (_req, res) => {
  const settings = await dbStore.read((db) => db.systemSettings);
  res.json({ settings });
});

adminRouter.patch('/settings', async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    demoModeEnabled: z.boolean().optional(),
    minRemainingMinutesForRequest: z.number().int().min(5).max(180).optional(),
    minRemainingMinutesForVolunteerDelivery: z.number().int().min(15).max(240).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid settings update' });
    return;
  }

  const settings = await dbStore.withLock((db) => {
    if (parsed.data.demoModeEnabled !== undefined) {
      db.systemSettings.demoModeEnabled = parsed.data.demoModeEnabled;
    }
    if (parsed.data.minRemainingMinutesForRequest !== undefined) {
      db.systemSettings.safetyRules.minRemainingMinutesForRequest =
        parsed.data.minRemainingMinutesForRequest;
    }
    if (parsed.data.minRemainingMinutesForVolunteerDelivery !== undefined) {
      db.systemSettings.safetyRules.minRemainingMinutesForVolunteerDelivery =
        parsed.data.minRemainingMinutesForVolunteerDelivery;
    }
    return db.systemSettings;
  });

  await dbStore.appendLog(req.user!.id, 'admin', 'UPDATE_SETTINGS', 'systemSettings', 'global', JSON.stringify(parsed.data));
  res.json({ settings });
});
