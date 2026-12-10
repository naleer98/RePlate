import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import path from 'node:path';
import { serverConfig } from './config.js';
import { getGeminiVerificationState } from './services/gemini.js';
import { createAuthRouter, type AuthServices } from './routes/authRoutes.js';
import { configureGoogleAuth } from './services/firebaseAuth.js';
import { createPasswordResetSender } from './services/resetEmail.js';
import { donationRouter } from './routes/donationRoutes.js';
import { workflowRouter } from './routes/workflowRoutes.js';
import { aiRouter } from './routes/aiRoutes.js';
import { analyticsRouter } from './routes/analyticsRoutes.js';
import { adminRouter } from './routes/adminRoutes.js';
import { notificationRouter } from './routes/notificationRoutes.js';

const authServices: AuthServices = {
  ...configureGoogleAuth(),
  sendPasswordReset: createPasswordResetSender(),
};

export function createApp(services = authServices) {
  const app = express();
  // Render terminates HTTPS at a reverse proxy.
  if (process.env.RENDER === 'true') app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      contentSecurityPolicy: false,
    })
  );

  app.use(
    cors({
      origin: serverConfig.nodeEnv === 'production' ? serverConfig.clientOrigin : true,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '4mb' }));

  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/uploads', express.static(serverConfig.uploadsDir));

  app.get('/api/health', (_req, res) => {
    const gemini = getGeminiVerificationState();
    res.json({
      ok: true,
      service: 'RePlate API',
      timezone: serverConfig.timezone,
      geminiConfigured: gemini.configured,
      geminiVerified: gemini.verified,
      geminiModel: gemini.verifiedModel || serverConfig.geminiTextModel,
      geminiErrorCode: gemini.errorCode,
      geminiErrorMessage: gemini.errorMessage,
      firebaseConfigured: Boolean(services.verifyGoogleIdentity),
      firebaseAuthError: services.googleAuthError,
      mapsConfigured: serverConfig.mapsConfigured,
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api', apiLimiter);

  app.use('/api/auth', createAuthRouter(services));
  app.use('/api/donations', donationRouter);
  app.use('/api', workflowRouter);
  app.use('/api/ai', rateLimit({ windowMs: 60 * 1000, max: 15, standardHeaders: true, legacyHeaders: false }), aiRouter);
  app.use('/api/analytics', analyticsRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/notifications', notificationRouter);

  // Serve built frontend in production when dist exists
  const distDir = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get(/.*/, (req, res, next) => {
      if (/^\/(api|uploads|assets)(\/|$)/.test(req.path) || !req.accepts('html')) {
        next();
        return;
      }
      res.set('Cache-Control', 'no-cache').sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Safe error handler (no stack traces leaked to users)
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (res.headersSent) return next(err);
    if (err instanceof SyntaxError) return res.status(400).json({ error: 'Invalid JSON request.' });
    if (err && typeof err === 'object' && 'status' in err && err.status === 413) {
      return res.status(413).json({ error: 'Request is too large.' });
    }
    if (err instanceof Error && err.name === 'MulterError') return res.status(400).json({ error: err.message });
    console.error('Unhandled RePlate request error.');
    return res.status(500).json({ error: 'Unexpected server error.' });
  });

  return app;
}
