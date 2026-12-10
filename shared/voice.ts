import type { LanguageCode } from './types.js';

export const VOICE_REQUEST_TIMEOUT_MS = 20_000;
export const VOICE_HISTORY_TURNS = 6;
export const VOICE_HISTORY_REPLY_LENGTH = 2000;

export interface VoiceHistoryTurn {
  message: string;
  reply: string;
}

export function compactVoiceHistory(history: readonly VoiceHistoryTurn[]): VoiceHistoryTurn[] {
  return history.slice(-3).map(({ message, reply }) => ({
    message: message.slice(0, 600),
    reply: reply.slice(0, 700),
  }));
}

export function detectNativeVoiceLanguage(text: string): 'ta' | 'si' | undefined {
  const tamil = text.match(/\p{Script=Tamil}/gu)?.length ?? 0;
  const sinhala = text.match(/\p{Script=Sinhala}/gu)?.length ?? 0;
  if (tamil > sinhala) return 'ta';
  if (sinhala > tamil) return 'si';
}

export function detectVoiceLanguage(text: string, fallback: LanguageCode): LanguageCode {
  return detectNativeVoiceLanguage(text) ?? (/\p{Script=Latin}/u.test(text) ? 'en' : fallback);
}
