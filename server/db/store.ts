import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import type {
  ActivityLog,
  AppNotification,
  Delivery,
  Donation,
  DonationRequest,
  ImpactRecord,
  SafetyReport,
  SystemSettings,
  UserProfile,
} from '../../shared/types.js';
import { DEFAULT_SYSTEM_SETTINGS } from '../../shared/constants.js';
import { serverConfig } from '../config.js';

export interface StoredUserRecord extends UserProfile {
  passwordHash?: string;
  firebaseUid?: string;
  sessionVersion?: string;
  revokedSessions?: Record<string, number>;
  passwordReset?: { digest: string; expiresAt: number };
}

export interface AIAnalysisRecord {
  id: string;
  userId: string;
  type: 'food_scan' | 'smart_match' | 'translation' | 'waste_prediction' | 'voice';
  model: string;
  summary: string;
  success: boolean;
  createdAt: string;
}

export interface DatabaseSchema {
  users: StoredUserRecord[];
  donations: Donation[];
  donationRequests: DonationRequest[];
  deliveries: Delivery[];
  safetyReports: SafetyReport[];
  notifications: AppNotification[];
  impactRecords: ImpactRecord[];
  activityLogs: ActivityLog[];
  aiAnalysis: AIAnalysisRecord[];
  systemSettings: SystemSettings;
}

const EMPTY_DB: DatabaseSchema = {
  users: [],
  donations: [],
  donationRequests: [],
  deliveries: [],
  safetyReports: [],
  notifications: [],
  impactRecords: [],
  activityLogs: [],
  aiAnalysis: [],
  systemSettings: DEFAULT_SYSTEM_SETTINGS,
};

/**
 * Persistent file-backed store with mutex lock for atomic transactions
 * (mirrors Firestore collections and transaction semantics for local dev & demo).
 */
class RePlateStore {
  private dbPath = path.join(serverConfig.dataDir, 'db.json');
  private cache: DatabaseSchema | null = null;
  private lockQueue: Promise<unknown> = Promise.resolve();

  async init(): Promise<void> {
    await fs.mkdir(serverConfig.dataDir, { recursive: true });
    await fs.mkdir(serverConfig.uploadsDir, { recursive: true });
    try {
      const raw = await fs.readFile(this.dbPath, 'utf8');
      this.cache = JSON.parse(raw) as DatabaseSchema;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      this.cache = structuredClone(EMPTY_DB);
      await this.flush();
    }
  }

  private async ensureLoaded(): Promise<DatabaseSchema> {
    if (!this.cache) {
      await this.init();
    }
    return this.cache!;
  }

  private async flush(db = this.cache): Promise<void> {
    if (!db) return;
    const tmpPath = `${this.dbPath}.tmp`;
    await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), { encoding: 'utf8', mode: 0o600 });
    await fs.rename(tmpPath, this.dbPath);
  }

  async withLock<T>(fn: (db: DatabaseSchema) => Promise<T> | T): Promise<T> {
    const run = this.lockQueue.then(async () => {
      const db = structuredClone(await this.ensureLoaded());
      const result = await fn(db);
      await this.flush(db);
      this.cache = db;
      return result;
    });
    this.lockQueue = run.catch(() => undefined);
    return run;
  }

  async read<T>(fn: (db: DatabaseSchema) => T): Promise<T> {
    const db = await this.ensureLoaded();
    return fn(db);
  }

  async getUserById(id: string): Promise<UserProfile | null> {
    const db = await this.ensureLoaded();
    const u = db.users.find((item) => item.id === id);
    if (!u) return null;
    return this.sanitizeUser(u);
  }

  async getStoredUserByEmail(email: string): Promise<StoredUserRecord | null> {
    const db = await this.ensureLoaded();
    const normalized = email.trim().toLowerCase();
    return db.users.find((item) => item.email.toLowerCase() === normalized) || null;
  }

  sanitizeUser(u: StoredUserRecord): UserProfile {
    const { passwordHash, firebaseUid, sessionVersion, revokedSessions, passwordReset, ...profile } = u;
    return profile;
  }

  generateId(prefix: string): string {
    return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
  }

  async appendLog(
    actorId: string,
    actorRole: ActivityLog['actorRole'],
    action: string,
    targetType: string,
    targetId: string,
    details: string
  ): Promise<void> {
    await this.withLock((db) => {
      db.activityLogs.unshift({
        id: this.generateId('log'),
        actorId,
        actorRole,
        action,
        targetType,
        targetId,
        details,
        createdAt: new Date().toISOString(),
      });
      if (db.activityLogs.length > 500) {
        db.activityLogs = db.activityLogs.slice(0, 500);
      }
    });
  }

  async addNotification(input: Omit<AppNotification, 'id' | 'read' | 'createdAt'>): Promise<AppNotification> {
    return this.withLock((db) => {
      const item: AppNotification = {
        ...input,
        id: this.generateId('notif'),
        read: false,
        createdAt: new Date().toISOString(),
      };
      db.notifications.unshift(item);
      return item;
    });
  }

  async recordAiActivity(
    userId: string,
    type: AIAnalysisRecord['type'],
    model: string,
    summary: string,
    success: boolean
  ): Promise<void> {
    await this.withLock((db) => {
      db.aiAnalysis.unshift({
        id: this.generateId('ai'),
        userId,
        type,
        model,
        summary,
        success,
        createdAt: new Date().toISOString(),
      });
      if (db.aiAnalysis.length > 300) {
        db.aiAnalysis = db.aiAnalysis.slice(0, 300);
      }
    });
  }
}

export const dbStore = new RePlateStore();
