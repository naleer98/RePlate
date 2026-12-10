import { Router, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { serverConfig } from '../config.js';
import { dbStore } from '../db/store.js';
import { optionalAuth, requireAuth, type AuthenticatedRequest } from '../auth.js';
import {
  analyzeFoodImageWithGemini,
  classifyGeminiError,
  createLiveEphemeralToken,
  explainSmartMatchWithGemini,
  explainWasteForecastWithGemini,
  getGeminiVerificationState,
  runVoiceAssistantWithGemini,
  synthesizeSpeechWithGemini,
  transcribeAudioWithGemini,
  translateTextWithGemini,
  verifyGeminiConnectivity,
} from '../services/gemini.js';
import { computeSmartMatches } from '../services/matching.js';
import { computeStatisticalWasteForecast } from '../services/forecasting.js';
import { isDonationEligible } from '../../shared/validation.js';
import type { LanguageCode } from '../../shared/types.js';
import { VOICE_HISTORY_REPLY_LENGTH, VOICE_HISTORY_TURNS, VOICE_REQUEST_TIMEOUT_MS } from '../../shared/voice.js';

export const aiRouter = Router();

const memoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

aiRouter.get('/status', (_req, res) => {
  const v = getGeminiVerificationState();
  res.json({
    geminiConfigured: v.configured,
    geminiVerified: v.verified,
    geminiModel: serverConfig.geminiTextModel,
    geminiCheckedAt: v.checkedAt,
    geminiErrorCode: v.errorCode,
    geminiErrorMessage: v.errorMessage,
    models: v.verified
      ? {
          multimodal: serverConfig.geminiTextModel,
          liveVoice: 'gemini-3.8-live',
          tts: 'gemini-3.8-flash-tts',
          transcribe: 'gemini-3.5-transcribe',
        }
      : null,
    mapsConfigured: serverConfig.mapsConfigured,
    firebaseConfigured: serverConfig.firebaseConfigured,
  });
});

aiRouter.post('/verify', async (_req, res) => {
  const state = await verifyGeminiConnectivity();
  res.status(state.verified ? 200 : state.errorCode === 'INVALID_API_KEY' ? 401 : state.errorCode === 'BILLING_REQUIRED' ? 403 : state.errorCode === 'QUOTA_EXCEEDED' ? 429 : 503).json({
    geminiConfigured: state.configured,
    geminiVerified: state.verified,
    checkedAt: state.checkedAt,
    errorCode: state.errorCode,
    errorMessage: state.errorMessage,
    verifiedModel: state.verifiedModel,
  });
});

aiRouter.post('/voice/live-token', optionalAuth, async (_req, res) => {
  if (!serverConfig.geminiConfigured) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server.',
      code: 'AI_NOT_CONFIGURED',
    });
    return;
  }
  try {
    const tokenInfo = await createLiveEphemeralToken();
    res.json(tokenInfo);
  } catch (err) {
    const classified = classifyGeminiError(err);
    res.status(classified.httpStatus).json({ error: classified.userMessage, code: classified.code });
  }
});

aiRouter.post('/scan-food', requireAuth, memoryUpload.single('image'), async (req: AuthenticatedRequest, res) => {
  if (!serverConfig.geminiConfigured) {
    res.status(503).json({
      error: 'Gemini API key is not configured on the server. Add GEMINI_API_KEY in .env to enable AI Food Scanner.',
      code: 'AI_NOT_CONFIGURED',
    });
    return;
  }
  if (!req.file) {
    res.status(400).json({ error: 'Please upload a food photograph to analyze.' });
    return;
  }
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(req.file.mimetype)) {
    res.status(400).json({ error: 'Unsupported image format. Please use JPEG, PNG, or WebP.' });
    return;
  }

  try {
    const base64 = req.file.buffer.toString('base64');
    const result = await analyzeFoodImageWithGemini(base64, req.file.mimetype);
    await dbStore.recordAiActivity(req.user!.id, 'food_scan', result.modelUsed, `Scanned food: ${result.likelyFoodName}`, true);
    res.json({ result });
  } catch (err) {
    const classified = classifyGeminiError(err);
    await dbStore.recordAiActivity(req.user!.id, 'food_scan', serverConfig.geminiTextModel, classified.userMessage, false);
    res.status(classified.httpStatus).json({ error: classified.userMessage, code: classified.code });
  }
});

aiRouter.get('/smart-match/:donationId', requireAuth, async (req: AuthenticatedRequest, res) => {
  const donationId = String(req.params.donationId);
  const language = ((req.query.lang as LanguageCode) || req.user?.preferredLanguage || 'en') as LanguageCode;

  const data = await dbStore.read((db) => {
    const donation = db.donations.find((d) => d.id === donationId);
    if (!donation) return null;
    const receivers = db.users
      .filter((u) => u.role === 'receiver')
      .map((u) => dbStore.sanitizeUser(u));
    const availableVolunteersCount = db.users.filter(
      (u) => u.role === 'volunteer' && u.verificationStatus === 'verified' && u.volunteerAvailable !== false
    ).length;
    return {
      donation,
      matches: computeSmartMatches(donation, receivers, availableVolunteersCount, db.systemSettings),
    };
  });

  if (!data) {
    res.status(404).json({ error: 'Donation not found' });
    return;
  }

  const v = getGeminiVerificationState();
  if (v.configured && data.matches.length > 0) {
    for (let i = 0; i < Math.min(3, data.matches.length); i++) {
      if (!data.matches[i].safetyEligible) continue;
      try {
        data.matches[i].explanation = await explainSmartMatchWithGemini(
          data.donation,
          data.matches[i],
          language
        );
        data.matches[i].aiGeneratedExplanation = true;
      } catch {
        // Keep deterministic explanation cleanly
      }
    }
    await dbStore.recordAiActivity(
      req.user!.id,
      'smart_match',
      serverConfig.geminiTextModel,
      `Ranked ${data.matches.length} receivers for ${data.donation.foodName}`,
      data.matches.some((m) => m.aiGeneratedExplanation)
    );
  }

  res.json({
    donationId,
    geminiConfigured: v.configured,
    geminiVerified: v.verified,
    matches: data.matches,
  });
});

aiRouter.post('/translate', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    text: z.string().min(2).max(2000),
    targetLanguage: z.enum(['en', 'ta', 'si']),
    donationId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid translation request' });
    return;
  }

  if (parsed.data.donationId) {
    const cached = await dbStore.read((db) => {
      const d = db.donations.find((item) => item.id === parsed.data.donationId);
      return d?.localizedDescriptions?.[parsed.data.targetLanguage];
    });
    if (cached) {
      res.json({ translatedText: cached, source: 'stored_translation' });
      return;
    }
  }

  if (!serverConfig.geminiConfigured) {
    res.status(503).json({
      error: 'Dynamic AI translation requires GEMINI_API_KEY on the server.',
      code: 'AI_NOT_CONFIGURED',
    });
    return;
  }

  try {
    const out = await translateTextWithGemini(parsed.data.text, parsed.data.targetLanguage);
    if (req.user) {
      await dbStore.recordAiActivity(req.user.id, 'translation', out.modelUsed, `Translated to ${parsed.data.targetLanguage}`, true);
    }
    res.json({ translatedText: out.translatedText, modelUsed: out.modelUsed, source: 'gemini' });
  } catch (err) {
    const classified = classifyGeminiError(err);
    res.status(classified.httpStatus).json({ error: classified.userMessage, code: classified.code });
  }
});

aiRouter.get('/waste-forecast', requireAuth, async (req: AuthenticatedRequest, res) => {
  const language = ((req.query.lang as LanguageCode) || req.user?.preferredLanguage || 'en') as LanguageCode;
  const donorId = req.user!.role === 'admin' && req.query.donorId ? String(req.query.donorId) : req.user!.id;

  const donorDonations = await dbStore.read((db) =>
    db.donations.filter((d) => d.donorId === donorId)
  );

  const v = getGeminiVerificationState();
  const forecast = computeStatisticalWasteForecast(donorDonations, v.verified);

  if (forecast.sufficientData && v.configured) {
    try {
      const aiInsights = await explainWasteForecastWithGemini(forecast, language);
      forecast.aiExplanation = aiInsights.explanation;
      forecast.aiRecommendations = aiInsights.recommendations;
      await dbStore.recordAiActivity(req.user!.id, 'waste_prediction', serverConfig.geminiTextModel, `Generated forecast from ${donorDonations.length} records`, true);
    } catch {
      // Keep statistical forecast without failing the endpoint
    }
  }

  res.json({ forecast });
});

async function respondToVoiceRequest<T>(res: Response, run: (signal: AbortSignal) => Promise<T>) {
  const disconnect = new AbortController();
  const onClose = () => disconnect.abort();
  res.once('close', onClose);
  const signal = AbortSignal.any([disconnect.signal, AbortSignal.timeout(VOICE_REQUEST_TIMEOUT_MS)]);
  try {
    signal.throwIfAborted();
    const result = await run(signal);
    signal.throwIfAborted();
    res.json(result);
  } catch (err) {
    if (disconnect.signal.aborted) return;
    const { httpStatus, code, userMessage } = classifyGeminiError(signal.reason ?? err);
    res.status(httpStatus).json({ error: userMessage, code });
  } finally {
    res.off('close', onClose);
  }
}

aiRouter.post('/voice/chat', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    message: z.string().trim().min(1).max(1000),
    language: z.enum(['en', 'ta', 'si']).default('en'),
    history: z.array(z.object({
      message: z.string().min(1).max(1000),
      reply: z.string().min(1).max(VOICE_HISTORY_REPLY_LENGTH),
    })).max(VOICE_HISTORY_TURNS).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Message is required' });
    return;
  }

  if (!serverConfig.geminiConfigured) {
    res.status(503).json({
      error: 'RePlate Voice AI requires GEMINI_API_KEY on the server.',
      code: 'AI_NOT_CONFIGURED',
    });
    return;
  }

  const user = req.user || null;
  await respondToVoiceRequest(res, async (signal) => {
    const turn = await runVoiceAssistantWithGemini({
      message: parsed.data.message,
      language: parsed.data.language,
      user,
      history: parsed.data.history,
      signal,
      executor: {
        searchNearbyFood: async ({ city, category, vegetarianOnly, minPortions }) => {
          return dbStore.read((db) =>
            db.donations
              .filter((d) => {
                const ok = isDonationEligible(d, Date.now(), db.systemSettings.safetyRules.minRemainingMinutesForRequest);
                if (!ok.eligible) return false;
                if (city && d.location.city.toLowerCase() !== city.toLowerCase()) return false;
                if (category && d.category.toLowerCase() !== category.toLowerCase()) return false;
                if (vegetarianOnly && !d.isVegetarian) return false;
                if (minPortions && d.remainingQuantity < minPortions) return false;
                return true;
              })
              .slice(0, 6)
              .map((d) => ({
                id: d.id,
                foodName: d.foodName,
                category: d.category,
                remainingQuantity: d.remainingQuantity,
                unit: d.unit,
                city: d.location.city,
                generalArea: d.location.generalArea,
                collectionDeadline: d.safety.collectionDeadline,
                isVegetarian: d.isVegetarian,
                knownAllergens: d.safety.knownAllergens,
              }))
          );
        },
        getFoodDetails: async ({ donationId }) => {
          return dbStore.read((db) => {
            const d = db.donations.find((item) => item.id === donationId);
            if (!d) return { error: 'Donation not found' };
            return {
              id: d.id,
              foodName: d.foodName,
              description: d.description,
              remainingQuantity: d.remainingQuantity,
              unit: d.unit,
              city: d.location.city,
              generalArea: d.location.generalArea,
              collectionDeadline: d.safety.collectionDeadline,
              storageCondition: d.safety.storageCondition,
              knownAllergens: d.safety.knownAllergens,
            };
          });
        },
        getImpactStatistics: async () => {
          return dbStore.read((db) => ({
            totalFoodRescuedKg: Math.round(db.impactRecords.reduce((s, r) => s + r.weightKg, 0) * 10) / 10,
            confirmedMealsDistributed: db.impactRecords.reduce((s, r) => s + r.portionsDelivered, 0),
            activeDonations: db.donations.filter((d) => ['active', 'partially_allocated'].includes(d.status)).length,
            includesDemoData: db.impactRecords.some((r) => r.isDemo),
          }));
        },
        getNotifications: async () => {
          if (!user) return { error: 'Please log in to check your notifications.' };
          return dbStore.read((db) =>
            db.notifications.filter((n) => n.userId === user.id).slice(0, 5)
          );
        },
        getDonationStatus: async () => {
          if (!user) return { error: 'Please log in as a donor to check donation status.' };
          return dbStore.read((db) =>
            db.donations.filter((d) => d.donorId === user.id).slice(0, 5).map((d) => ({
              id: d.id,
              foodName: d.foodName,
              status: d.status,
              remainingQuantity: d.remainingQuantity,
              unit: d.unit,
            }))
          );
        },
        getRequestStatus: async () => {
          if (!user) return { error: 'Please log in as a receiver to check request status.' };
          return dbStore.read((db) =>
            db.donationRequests.filter((r) => r.receiverId === user.id).slice(0, 5)
          );
        },
        getDeliveryStatus: async () => {
          if (!user) return { error: 'Please log in to track deliveries.' };
          return dbStore.read((db) =>
            db.deliveries
              .filter((d) => d.volunteerId === user.id || d.receiverId === user.id || d.donorId === user.id)
              .slice(0, 5)
              .map((d) => ({
                id: d.id,
                foodName: d.foodName,
                status: d.status,
                pickupArea: d.pickupLocation.generalArea,
                dropoffArea: d.dropoffLocation.generalArea,
              }))
          );
        },
      },
    }).catch((err) => {
      if (user && !(signal.aborted && signal.reason?.name === 'AbortError')) {
        const failure = classifyGeminiError(signal.reason ?? err);
        void dbStore.recordAiActivity(user.id, 'voice', serverConfig.geminiTextModel, failure.userMessage, false)
          .catch(() => console.warn('Could not record voice assistant activity.'));
      }
      throw err;
    });

    if (user) {
      void dbStore.recordAiActivity(user.id, 'voice', turn.modelUsed, `Voice query (${turn.replyLanguage}) tools: ${turn.executedTools.join(',')}`, true)
        .catch(() => console.warn('Could not record voice assistant activity.'));
    }
    return turn;
  });
});

aiRouter.post('/voice/tts', optionalAuth, async (req, res) => {
  const schema = z.object({
    text: z.string().min(1).max(1200),
    language: z.enum(['en', 'ta', 'si']).default('en'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Text is required for TTS' });
    return;
  }
  if (!serverConfig.geminiConfigured) {
    res.status(503).json({ error: 'Gemini TTS requires GEMINI_API_KEY on the server.', code: 'AI_NOT_CONFIGURED' });
    return;
  }
  await respondToVoiceRequest(res, (signal) => synthesizeSpeechWithGemini(parsed.data.text, parsed.data.language, signal));
});

aiRouter.post('/voice/transcribe', optionalAuth, memoryUpload.single('audio'), async (req, res) => {
  if (!serverConfig.geminiConfigured) {
    res.status(503).json({ error: 'Gemini speech transcription requires GEMINI_API_KEY on the server.', code: 'AI_NOT_CONFIGURED' });
    return;
  }
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'Audio recording is required' });
    return;
  }
  const language = z.enum(['en', 'ta', 'si']).default('en').safeParse(req.body?.language);
  if (!language.success) {
    res.status(400).json({ error: 'Choose English, Tamil, or Sinhala for transcription.' });
    return;
  }
  await respondToVoiceRequest(res, (signal) =>
    transcribeAudioWithGemini(
      file.buffer.toString('base64'),
      file.mimetype || 'audio/webm',
      language.data,
      signal
    )
  );
});
