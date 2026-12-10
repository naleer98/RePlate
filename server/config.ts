import dotenv from 'dotenv';
import crypto from 'node:crypto';
import path from 'node:path';

dotenv.config();

const rawGeminiKey = (process.env.GEMINI_API_KEY || '').trim();
const isPlaceholderGeminiKey =
  !rawGeminiKey ||
  rawGeminiKey === 'your-gemini-api-key-here' ||
  rawGeminiKey.startsWith('replace-');

const rawFirebaseProjectId = (process.env.FIREBASE_PROJECT_ID || '').trim();
const rawFirebaseClientEmail = (process.env.FIREBASE_CLIENT_EMAIL || '').trim();
const rawFirebasePrivateKey = (process.env.FIREBASE_PRIVATE_KEY || '').trim();

const production = process.env.NODE_ENV === 'production';
const sessionSecret = (process.env.SESSION_SECRET || '').trim();
if (production && (sessionSecret.length < 32 || sessionSecret.includes('replace-with'))) {
  throw new Error('Production requires a random SESSION_SECRET of at least 32 characters.');
}

export const serverConfig = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  timezone: process.env.APP_TIMEZONE || 'Asia/Colombo',
  clientOrigin: process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
  publicOrigin: process.env.PUBLIC_APP_URL || process.env.RENDER_EXTERNAL_URL || process.env.CLIENT_ORIGIN || (production ? '' : 'http://localhost:5173'),
  resetEmailApiKey: (process.env.RESEND_API_KEY || '').trim(),
  resetEmailFrom: (process.env.PASSWORD_RESET_FROM || '').trim(),
  sessionSecret:
    process.env.SESSION_SECRET && process.env.SESSION_SECRET !== 'replace-with-strong-random-secret'
      ? process.env.SESSION_SECRET
      : crypto.createHash('sha256').update(process.cwd() + '_replate_dev_secret').digest('hex'),
  geminiApiKey: isPlaceholderGeminiKey ? '' : rawGeminiKey,
  geminiConfigured: !isPlaceholderGeminiKey,
  geminiTextModel: process.env.GEMINI_MODEL?.trim() || 'gemini-3.1-flash-lite',
  geminiFallbackModels: process.env.GEMINI_FALLBACK_MODELS?.split(',').map((value) => value.trim()).filter(Boolean),
  firebaseConfigured: Boolean(rawFirebaseProjectId && rawFirebaseClientEmail && rawFirebasePrivateKey),
  firebaseProjectId: rawFirebaseProjectId,
  firebaseClientEmail: rawFirebaseClientEmail,
  firebasePrivateKey: rawFirebasePrivateKey.replace(/\\n/g, '\n'),
  firebaseStorageBucket: (process.env.FIREBASE_STORAGE_BUCKET || '').trim(),
  mapsConfigured: Boolean(
    process.env.VITE_GOOGLE_MAPS_API_KEY &&
      !process.env.VITE_GOOGLE_MAPS_API_KEY.startsWith('your-')
  ),
  dataDir: path.resolve(process.env.REPLATE_DATA_DIR || path.join(process.cwd(), 'server', 'data')),
  uploadsDir: path.resolve(process.env.REPLATE_UPLOADS_DIR || path.join(process.cwd(), 'server', 'uploads')),
};
