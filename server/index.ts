import { createApp } from './app.js';
import { serverConfig } from './config.js';
import { ensureSeeded } from './db/seed.js';
import { getGeminiVerificationState, isTransientGeminiError, verifyGeminiConnectivity } from './services/gemini.js';

async function start() {
  await ensureSeeded();
  const app = createApp();
  app.listen(serverConfig.port, '0.0.0.0', () => {
    console.log(`RePlate API listening on port ${serverConfig.port}`);
    void checkGeminiOnStartup();
  });
}

async function checkGeminiOnStartup() {
  const verify = async () => {
    const state = await verifyGeminiConnectivity();
    const label = state.verified ? `verified (${state.verifiedModel})`
      : state.configured ? `configured but verification failed (${state.errorCode})` : 'not configured';
    console.log(`RePlate Gemini: ${label}`);
    return state;
  };

  const state = await verify();
  if (isTransientGeminiError(state.errorCode)) {
    setTimeout(() => {
      if (!getGeminiVerificationState().verified) void verify();
    }, 30_000).unref();
  }
}

start().catch((err) => {
  console.error('Failed to start RePlate server:', err);
  process.exit(1);
});
