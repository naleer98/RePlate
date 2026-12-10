// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { serverConfig } from '../server/config.js';
import { transcribeAudioWithGemini } from '../server/services/gemini.js';

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class { interactions = { create }; },
}));

const geminiConfigured = serverConfig.geminiConfigured;
afterEach(() => {
  serverConfig.geminiConfigured = geminiConfigured;
  create.mockReset();
});

it('uses a multimodal model with a native-script transcription instruction for Sinhala', async () => {
  serverConfig.geminiConfigured = true;
  create.mockResolvedValue({ status: 'completed', output_text: 'ආයුබෝවන්' });
  await expect(transcribeAudioWithGemini('fixture-audio', 'audio/wav', 'si')).resolves.toMatchObject({
    language: 'si', transcript: 'ආයුබෝවන්',
  });
  expect(create.mock.calls[0][0]).toMatchObject({
    model: serverConfig.geminiTextModel,
    input: [
      { type: 'text', text: expect.stringContaining('native script without translating') },
      { type: 'audio', data: 'fixture-audio', mime_type: 'audio/wav' },
    ],
    store: false,
  });
});

it.each(['en', 'ta'] as const)('keeps the dedicated transcriber for %s', async (language) => {
  serverConfig.geminiConfigured = true;
  create.mockResolvedValue({ status: 'completed', output_text: 'fixture' });
  await transcribeAudioWithGemini('fixture-audio', 'audio/wav', language);
  expect(create.mock.calls[0][0]).toMatchObject({
    model: 'gemini-3.5-transcribe', input: [{ type: 'audio', data: 'fixture-audio' }],
  });
});
