// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import type { GoogleGenAI } from '@google/genai';
import { withGeminiModelFallback } from '../server/services/gemini.js';

const list = vi.fn(async () => [
  { name: 'models/gemini-3.6-flash' },
  { name: 'models/gemini-3.8-flash' },
]);
const api = { models: { list } } as unknown as GoogleGenAI;
const providerError = (status: number) => Object.assign(new Error(`Provider error ${status}`), { status });

describe('Gemini model fallback', () => {
  it('skips unavailable catalog entries and falls back on HTTP 503 and 429', async () => {
    const run = vi.fn<(model: string, signal: AbortSignal) => Promise<string>>()
      .mockRejectedValueOnce(providerError(503))
      .mockRejectedValueOnce(providerError(429))
      .mockResolvedValueOnce('processed');
    const response = await withGeminiModelFallback(api, 'models/gemini-3.1-flash-lite', 'text', AbortSignal.timeout(5000), run);
    expect(run.mock.calls.map(([model]) => model)).toEqual(['gemini-3.1-flash-lite', 'gemini-3.6-flash', 'gemini-3.8-flash']);
    expect(response).toEqual({ result: 'processed', modelUsed: 'gemini-3.8-flash' });
    expect(list).toHaveBeenCalledOnce();
  });

  it('surfaces permanent credential errors without trying another model', async () => {
    const run = vi.fn().mockRejectedValue(providerError(401));
    await expect(withGeminiModelFallback(api, 'gemini-3.1-flash-lite', 'text', AbortSignal.timeout(5000), run)).rejects.toMatchObject({ status: 401 });
    expect(run).toHaveBeenCalledOnce();
  });

  it('keeps in-progress tool interactions on the original model', async () => {
    const run = vi.fn().mockRejectedValueOnce(providerError(503)).mockResolvedValueOnce('done');
    await expect(withGeminiModelFallback(api, 'gemini-3.6-flash', undefined, AbortSignal.timeout(5000), run)).resolves.toMatchObject({ modelUsed: 'gemini-3.6-flash' });
    expect(run.mock.calls.map(([model]) => model)).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash']);
  });
});
