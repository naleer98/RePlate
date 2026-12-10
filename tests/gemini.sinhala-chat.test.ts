// @vitest-environment node
import { afterEach, expect, it, vi } from 'vitest';
import { serverConfig } from '../server/config.js';
import { runVoiceAssistantWithGemini, type VoiceToolExecutor } from '../server/services/gemini.js';

const { create, list } = vi.hoisted(() => ({ create: vi.fn(), list: vi.fn() }));
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    interactions = { create };
    models = { list };
  },
}));
const originalConfig = { ...serverConfig };
afterEach(() => {
  Object.assign(serverConfig, originalConfig);
  vi.resetAllMocks();
});

const response = { id: 'provider-interaction', status: 'completed', output_text: 'ආයුබෝවන්!' };
const chat = (options: Partial<Parameters<typeof runVoiceAssistantWithGemini>[0]> = {}) => {
  serverConfig.geminiConfigured = true;
  serverConfig.geminiFallbackModels = ['gemini-3.6-flash', 'gemini-3.8-flash'];
  return runVoiceAssistantWithGemini({
    message: 'ඔබට පුළුවන් මොනවාද?',
    language: 'si',
    history: Array.from({ length: 6 }, () => ({ message: 'm'.repeat(900), reply: 'r'.repeat(1500) })),
    user: null,
    executor: {} as VoiceToolExecutor,
    signal: AbortSignal.timeout(20_000),
    ...options,
  });
};

it('starts directly on the Sinhala model with three compact turns and no catalog request', async () => {
  create.mockResolvedValue(response);
  await expect(chat()).resolves.toMatchObject({ modelUsed: 'gemini-3.5-flash-lite', replyText: response.output_text });
  const [request] = create.mock.calls[0];
  expect(request.generation_config.thinking_level).toBe('low');
  expect(request.input).toHaveLength(7);
  expect(request.input[0].content[0].text).toHaveLength(600);
  expect(request.input[1].content[0].text).toHaveLength(700);
  expect(list).not.toHaveBeenCalled();
});

it('tries another model after a 503, skips the cooling model, and propagates cancellation', async () => {
  create.mockRejectedValueOnce(Object.assign(new Error('unavailable'), { status: 503 })).mockResolvedValueOnce(response);
  await expect(chat()).resolves.toMatchObject({ modelUsed: 'gemini-3.6-flash' });
  expect(create.mock.calls.map(([request]) => request.model)).toEqual(['gemini-3.5-flash-lite', 'gemini-3.6-flash']);
  const controller = new AbortController();
  let attemptSignal: AbortSignal | undefined;
  create.mockImplementationOnce((_request, options) => new Promise((_resolve, reject) => {
    attemptSignal = options.signal;
    options.signal.addEventListener('abort', () => reject(options.signal.reason), { once: true });
  }));
  const pending = chat({ signal: controller.signal });
  controller.abort();
  await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
  expect(attemptSignal?.aborted).toBe(true);
  expect(create.mock.calls.map(([request]) => request.model)).toEqual([
    'gemini-3.5-flash-lite', 'gemini-3.6-flash', 'gemini-3.6-flash',
  ]);
});
