import React, { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Send,
  X,
  Square,
  RotateCcw,
  CheckCircle2,
  Sparkles,
  Loader2,
} from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { ApiError, apiFetch } from '@/lib/api';
import { setAppLanguage } from '@/i18n';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Button, IconButton } from '@/components/ui/Button';
import { LanguageSelector } from '@/components/ui/LanguageSelector';
import type { LanguageCode } from '@shared/types';
import { detectVoiceLanguage, VOICE_HISTORY_REPLY_LENGTH, VOICE_HISTORY_TURNS, VOICE_REQUEST_TIMEOUT_MS, type VoiceHistoryTurn } from '@shared/voice';
import './voice-assistant.css';

const VoiceMarkdown = lazy(() => import('./VoiceMarkdown'));

interface VoiceMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  language: LanguageCode;
  markdown?: boolean;
  executedTools?: string[];
  pendingConfirmation?: {
    action: 'requestFood' | 'submitDonation';
    summary: string;
    payload: Record<string, unknown>;
  };
}

interface VoiceCapture {
  stop?: () => void;
  cancel?: () => void;
}

const SPEECH_LANG_MAP: Record<LanguageCode, string> = {
  en: 'en-LK',
  ta: 'ta-LK',
  si: 'si-LK',
};

function voiceErrorKey(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429 || error.code === 'QUOTA_EXCEEDED') return 'voice.quotaError';
    switch (error.code) {
      case 'AI_NOT_CONFIGURED': return 'voice.aiUnavailable';
      case 'GEMINI_TIMEOUT': return 'voice.timeoutError';
      case 'GEMINI_NETWORK_ERROR': return 'voice.providerNetworkError';
      case 'GEMINI_TEMPORARILY_UNAVAILABLE': return 'voice.providerBusy';
      case 'INVALID_API_KEY':
      case 'BILLING_REQUIRED': return 'voice.accessError';
      case 'MODEL_UNAVAILABLE': return 'voice.modelError';
    }
  }
  if (error instanceof TypeError) return 'voice.networkError';
  if (error instanceof Error && error.name === 'TimeoutError') return 'voice.timeoutError';
  return 'voice.responseUnavailable';
}

async function withVoiceDeadline<T>(controller: AbortController, request: (signal: AbortSignal) => Promise<T>) {
  const timer = window.setTimeout(() => {
    controller.abort(new DOMException('Voice request timed out', 'TimeoutError'));
  }, VOICE_REQUEST_TIMEOUT_MS + 5000);
  try {
    return await request(controller.signal);
  } catch (error) {
    throw controller.signal.reason ?? error;
  } finally {
    window.clearTimeout(timer);
  }
}

export function VoiceAssistant() {
  const { user } = useApp();
  return <VoiceAssistantPanel key={user?.id ?? 'guest'} />;
}

function VoiceAssistantPanel() {
  const { t, i18n } = useTranslation();
  const { voiceOpen, setVoiceOpen, systemStatus, isOnline, refreshSystemStatus, setVoiceDraftDonation, refreshNotificationsCount } = useApp();
  const navigate = useNavigate();

  const currentLang = (i18n.language as LanguageCode) || 'en';
  const [messages, setMessages] = useState<VoiceMessage[]>([]);
  const [inputText, setInputText] = useState('');
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [muted, setMuted] = useState(false);
  const [micError, setMicError] = useState<string | null>(null);
  const [lastReplyModel, setLastReplyModel] = useState<string>();
  const history = useRef<VoiceHistoryTurn[]>([]);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const speechRequest = useRef<AbortController | null>(null);
  const lastAudio = useRef<{ text: string; language: LanguageCode; url: string } | null>(null);
  const playbackId = useRef(0);
  const activeRequest = useRef<AbortController | null>(null);
  const captureRef = useRef<VoiceCapture | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  const stopPlayback = () => {
    playbackId.current += 1;
    speechRequest.current?.abort();
    speechRequest.current = null;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
  };

  const cancelCapture = () => {
    const capture = captureRef.current;
    captureRef.current = null;
    capture?.cancel?.();
    setListening(false);
  };

  const cancelRequest = () => {
    activeRequest.current?.abort();
    activeRequest.current = null;
    setProcessing(false);
  };

  const runRequest = async (run: (signal: AbortSignal) => Promise<void>, onError: (error: unknown) => void) => {
    if (activeRequest.current) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setProcessing(true);
    try {
      await withVoiceDeadline(controller, run);
    } catch (error) {
      if (activeRequest.current === controller) onError(error);
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setProcessing(false);
      }
    }
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      cancelCapture();
      cancelRequest();
    };
  }, []);

  useEffect(() => {
    if (!voiceOpen || !isOnline) return;
    let controller: AbortController | undefined;
    const refresh = () => {
      controller?.abort();
      controller = new AbortController();
      void withVoiceDeadline(controller, refreshSystemStatus).catch(() => undefined);
    };
    refresh();
    const timer = systemStatus.geminiConfigured && !systemStatus.geminiVerified
      ? window.setInterval(refresh, 15_000)
      : undefined;
    return () => {
      controller?.abort();
      window.clearInterval(timer);
    };
  }, [voiceOpen, isOnline, refreshSystemStatus, systemStatus.geminiConfigured, systemStatus.geminiVerified]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!voiceOpen || !dialog) return;

    const opener = document.activeElement;
    dialog.showModal();
    const viewport = window.visualViewport;
    const fitViewport = () => {
      if (!viewport) return;
      dialog.style.setProperty('--voice-viewport-height', `${viewport.height}px`);
      dialog.style.setProperty('--voice-viewport-top', `${viewport.offsetTop}px`);
    };
    fitViewport();
    viewport?.addEventListener('resize', fitViewport);
    viewport?.addEventListener('scroll', fitViewport);
    return () => {
      dialog.close();
      viewport?.removeEventListener('resize', fitViewport);
      viewport?.removeEventListener('scroll', fitViewport);
      if (opener instanceof HTMLElement && opener !== document.body && opener.isConnected) opener.focus();
      else launcherRef.current?.focus();
    };
  }, [voiceOpen]);

  useEffect(() => {
    const container = scrollRef.current;
    if (!voiceOpen || !container) return;
    const reduceMotion = document.documentElement.dataset.reducedMotion === 'true' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = requestAnimationFrame(() => {
      container.scrollTo({ top: container.scrollHeight, behavior: reduceMotion ? 'instant' : 'smooth' });
    });
    return () => cancelAnimationFrame(frame);
  }, [voiceOpen, messages, processing]);

  const closeAssistant = () => {
    stopPlayback();
    cancelCapture();
    cancelRequest();
    setVoiceOpen(false);
  };

  const speakResponse = async (message: Pick<VoiceMessage, 'text' | 'language' | 'markdown'>, force = false, useGemini = true) => {
    if ((muted && !force) || !message.text.trim()) return;
    stopPlayback();
    const requestId = playbackId.current;
    const { language } = message;
    setSpeaking(true);
    const controller = new AbortController();
    speechRequest.current = controller;
    const finish = () => { if (requestId === playbackId.current) setSpeaking(false); };
    let playing = false;
    try {
      const text = message.markdown
        ? (await import('./VoiceMarkdown')).markdownToSpeech(message.text)
        : message.text;
      if (!text || controller.signal.aborted) return;

      if (useGemini && systemStatus.geminiConfigured && text.length <= 1200) {
        try {
          let src = lastAudio.current?.text === text && lastAudio.current.language === language
            ? lastAudio.current.url
            : undefined;
          if (!src) {
            const tts = await withVoiceDeadline(controller, (signal) =>
              apiFetch<{ audioBase64: string; mimeType: string }>('/api/ai/voice/tts', {
                method: 'POST',
                body: JSON.stringify({ text, language }),
                signal,
              })
            );
            src = `data:${tts.mimeType};base64,${tts.audioBase64}`;
          }
          if (requestId !== playbackId.current) return;
          const audio = new Audio(src);
          audioRef.current = audio;
          audio.onended = finish;
          audio.onerror = finish;
          await audio.play();
          if (requestId !== playbackId.current) return;
          lastAudio.current = { text, language, url: src };
          playing = true;
          return;
        } catch {
          // Try the device's speech engine if Gemini audio is unavailable.
        }
      }

      if (requestId !== playbackId.current) return;
      if ('speechSynthesis' in window) {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = SPEECH_LANG_MAP[language];
        const voices = window.speechSynthesis.getVoices();
        const voice = voices.find((item) => item.lang.toLowerCase() === utter.lang.toLowerCase())
          ?? voices.find((item) => item.lang.toLowerCase().split(/[-_]/)[0] === language);
        if (voice) utter.voice = voice;
        if (!voices.length || voice) {
          utter.onend = finish;
          utter.onerror = () => {
            if (requestId === playbackId.current) setMicError(t('voice.speechUnavailable', { lng: language }));
            finish();
          };
          window.speechSynthesis.speak(utter);
          playing = true;
          return;
        }
      }
      setMicError(t('voice.speechUnavailable', { lng: language }));
    } catch {
      if (requestId === playbackId.current) setMicError(t('voice.speechUnavailable', { lng: language }));
    } finally {
      if (speechRequest.current === controller) speechRequest.current = null;
      if (!playing) finish();
    }
  };

  const lastAssistant = [...messages].reverse().find((message) => message.sender === 'assistant');

  const sendMessageToAssistant = async (textToSend: string) => {
    const trimmed = textToSend.trim();
    if (!trimmed || activeRequest.current || captureRef.current) return;

    setMicError(null);
    stopPlayback();
    const inputLanguage = detectVoiceLanguage(trimmed, lastAssistant?.language ?? currentLang);
    const userMsg: VoiceMessage = {
      id: `u_${Date.now()}`,
      sender: 'user',
      text: trimmed,
      language: inputLanguage,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputText('');
    const requestId = playbackId.current;

    await runRequest(async (signal) => {
      const res = await apiFetch<{
        replyText: string;
        replyLanguage: LanguageCode;
        modelUsed: string;
        executedTools: string[];
        navigationTarget?: string;
        languageChange?: LanguageCode;
        donationDraft?: Record<string, unknown>;
        pendingConfirmation?: VoiceMessage['pendingConfirmation'];
      }>('/api/ai/voice/chat', {
        method: 'POST',
        signal,
        body: JSON.stringify({
          message: trimmed,
          language: inputLanguage,
          history: history.current,
        }),
      });

      if (signal.aborted) return;
      setLastReplyModel(res.modelUsed);
      history.current = [...history.current, { message: trimmed, reply: res.replyText.slice(0, VOICE_HISTORY_REPLY_LENGTH) }]
        .slice(-VOICE_HISTORY_TURNS);
      const replyLanguage = res.replyLanguage ?? res.languageChange ?? inputLanguage;
      if (!systemStatus.geminiVerified || res.modelUsed !== systemStatus.geminiModel) {
        void withVoiceDeadline(new AbortController(), refreshSystemStatus).catch(() => undefined);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a_${Date.now()}`,
          sender: 'assistant',
          text: res.replyText,
          language: replyLanguage,
          markdown: true,
          executedTools: res.executedTools,
          pendingConfirmation: res.pendingConfirmation,
        },
      ]);

      if (res.languageChange) setAppLanguage(res.languageChange);
      if (res.donationDraft) setVoiceDraftDonation(res.donationDraft);
      if (res.navigationTarget) navigate(res.navigationTarget);

      if (requestId === playbackId.current) {
        const guidance = res.pendingConfirmation ? `\n\n${t('voice.confirmationHint', { lng: replyLanguage })}` : '';
        void speakResponse({ text: res.replyText + guidance, language: replyLanguage, markdown: true });
      }
    }, (error) => {
      const msg = t(voiceErrorKey(error), { lng: inputLanguage });
      setMessages((prev) => [
        ...prev,
        {
          id: `e_${Date.now()}`,
          sender: 'assistant',
          text: msg,
          language: inputLanguage,
        },
      ]);
      if (requestId === playbackId.current) {
        void speakResponse({ text: msg, language: inputLanguage }, false, false);
      }
    });
  };

  const handleConfirmPendingAction = async (msgId: string, confirmation: NonNullable<VoiceMessage['pendingConfirmation']>) => {
    if (confirmation.action === 'requestFood') {
      try {
        await apiFetch('/api/requests', {
          method: 'POST',
          body: JSON.stringify({
            donationId: confirmation.payload.donationId,
            requestedQuantity: confirmation.payload.requestedQuantity,
            fulfillmentMethod: confirmation.payload.fulfillmentMethod || 'self_pickup',
          }),
        });
        await refreshNotificationsCount();
        setMessages((prev) =>
          prev.map((m) => (m.id === msgId ? { ...m, pendingConfirmation: undefined } : m))
        );
        const message: VoiceMessage = { id: `c_${Date.now()}`, sender: 'assistant', text: t('voice.requestSubmitted'), language: currentLang };
        setMessages((prev) => [...prev, message]);
        void speakResponse(message);
      } catch (err) {
        const errText = err instanceof Error ? err.message : 'Could not complete food request.';
        setMessages((prev) => [...prev, { id: `ce_${Date.now()}`, sender: 'assistant', text: errText, language: currentLang }]);
      }
    }
  };

  const startListening = async () => {
    if (captureRef.current || activeRequest.current) return;
    setMicError(null);
    stopPlayback();
    const capture: VoiceCapture = {};
    captureRef.current = capture;

    const canRecord = typeof navigator.mediaDevices?.getUserMedia === 'function' && typeof MediaRecorder !== 'undefined';
    // Device recognition uses one locale. Prefer Gemini transcription for automatic detection.
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (SpeechRec && (!canRecord || !systemStatus.geminiConfigured)) {
      try {
        const rec = new SpeechRec() as {
          lang: string;
          interimResults: boolean;
          maxAlternatives: number;
          onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
          onerror: (e: { error: string }) => void;
          onend: () => void;
          start: () => void;
          stop: () => void;
          abort: () => void;
        };
        rec.lang = SPEECH_LANG_MAP[lastAssistant?.language ?? currentLang];
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        rec.onresult = (event) => {
          if (captureRef.current !== capture) return;
          const last = event.results[event.results.length - 1];
          if (last?.[0]?.transcript) {
            setInputText(last[0].transcript);
          }
        };
        rec.onerror = (e) => {
          if (captureRef.current !== capture) return;
          captureRef.current = null;
          if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
            setMicError(t('voice.micDenied'));
          } else {
            setMicError(`Speech recognition issue (${e.error}). Please edit or type your message below.`);
          }
          setListening(false);
        };
        rec.onend = () => {
          if (captureRef.current === capture) {
            captureRef.current = null;
            setListening(false);
          }
        };
        capture.stop = () => rec.stop();
        capture.cancel = () => rec.abort();
        setListening(true);
        rec.start();
        return;
      } catch {
        capture.stop = undefined;
        capture.cancel = undefined;
        setListening(false);
      }
    }

    if (canRecord) {
      let stream: MediaStream | undefined;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const release = () => stream?.getTracks().forEach((track) => track.stop());
        if (captureRef.current !== capture) {
          release();
          return;
        }
        const mimeType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus']
          .find((type) => MediaRecorder.isTypeSupported(type));
        const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
        const chunks: BlobPart[] = [];
        let timer: number | undefined;
        recorder.onerror = () => {
          if (captureRef.current !== capture) return;
          cancelCapture();
          setMicError(t('voice.micDenied'));
        };
        recorder.ondataavailable = (ev) => { if (ev.data.size) chunks.push(ev.data); };
        recorder.onstop = async () => {
          window.clearTimeout(timer);
          release();
          if (captureRef.current !== capture) return;
          captureRef.current = null;
          setListening(false);
          const type = recorder.mimeType.split(';')[0];
          const blob = new Blob(chunks, { type });
          if (!blob.size) {
            setMicError(t('voice.unclearAudio'));
            return;
          }
          const fd = new FormData();
          fd.append('audio', blob, `voice.${type.split('/')[1] || 'webm'}`);
          fd.append('language', lastAssistant?.language ?? currentLang);
          await runRequest(async (signal) => {
            const res = await apiFetch<{ transcript: string }>('/api/ai/voice/transcribe', {
              method: 'POST',
              body: fd,
              signal,
            });
            if (signal.aborted) return;
            if (res.transcript.trim()) setInputText(res.transcript);
            else setMicError(t('voice.unclearAudio'));
          }, (error) => setMicError(t(voiceErrorKey(error))));
        };
        capture.stop = () => { if (recorder.state === 'recording') recorder.stop(); };
        capture.cancel = () => {
          window.clearTimeout(timer);
          capture.stop?.();
          release();
        };
        recorder.start();
        setListening(true);
        timer = window.setTimeout(capture.stop, 15_000);
      } catch {
        stream?.getTracks().forEach((track) => track.stop());
        if (captureRef.current !== capture) return;
        captureRef.current = null;
        setMicError(t('voice.micDenied'));
        setListening(false);
      }
    } else {
      captureRef.current = null;
      setMicError(t('voice.micDenied'));
    }
  };

  const stopListening = () => {
    captureRef.current?.stop?.();
    setListening(false);
  };

  const suggestions = t('voice.suggestions', { returnObjects: true }) as string[];

  return (
    <>
      <button
        ref={launcherRef}
        type="button"
        onClick={() => setVoiceOpen(true)}
        aria-label={t('voice.title')}
        aria-haspopup="dialog"
        className={voiceOpen ? 'hidden' : 'voice-launcher'}
      >
        <span className="voice-launcher-icon"><Mic size={21} aria-hidden="true" /></span>
        <span className="hidden sm:inline">{t('hero.ctaVoice')}</span>
      </button>

      {voiceOpen && (
        <dialog
          ref={dialogRef}
          className="voice-dialog"
          aria-labelledby="replate-voice-title"
          onCancel={(event) => {
            event.preventDefault();
            closeAssistant();
          }}
        >
          <div className="voice-panel">
            <header className="voice-header">
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-3">
                  <BrandLogo size="sm" className="shrink-0" />
                  <div className="min-w-0">
                    <h2 id="replate-voice-title" className="text-lg font-bold text-forest">{t('voice.title')}</h2>
                    {systemStatus.geminiModel && (
                      <p className="voice-model" lang="en">
                        <span
                          className={systemStatus.geminiVerified ? 'voice-model-dot is-ready' : 'voice-model-dot'}
                          aria-hidden="true"
                        />
                        <span>{systemStatus.geminiModel}</span>
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <IconButton
                    label={muted ? t('voice.unmute') : t('voice.mute')}
                    variant="ghost"
                    onClick={() => {
                      if (!muted) stopPlayback();
                      setMuted((value) => !value);
                    }}
                  >
                    {muted ? <VolumeX size={19} aria-hidden="true" /> : <Volume2 size={19} aria-hidden="true" />}
                  </IconButton>
                  <IconButton label={t('common.close')} variant="ghost" onClick={closeAssistant}>
                    <X size={20} aria-hidden="true" />
                  </IconButton>
                </div>
              </div>
              <LanguageSelector compact />
            </header>

            <div ref={scrollRef} className="voice-transcript" role="log" aria-label={t('voice.conversation')}>
              {!systemStatus.geminiVerified && (
                <p className="voice-notice" title={systemStatus.geminiErrorMessage}>
                  {t(systemStatus.geminiConfigured
                    ? lastReplyModel && lastReplyModel !== systemStatus.geminiModel ? 'voice.aiFallback' : 'voice.aiUnverified'
                    : 'voice.aiUnavailable')}
                </p>
              )}

              {messages.length === 0 && (
                <div className="voice-intro">
                  <div className="voice-intro-icon"><Mic size={21} aria-hidden="true" /></div>
                  <div className="min-w-0">
                    <h3 className="text-base font-bold text-forest">{t('voice.tapToSpeak')}</h3>
                    <p className="text-sm text-muted">{t('voice.spokenGuide')}</p>
                    <Button
                      variant="outline"
                      size="sm"
                      className="mt-3"
                      disabled={listening || processing}
                      onClick={() => void speakResponse({ text: t('voice.spokenGuide'), language: currentLang }, true)}
                      leftIcon={<Volume2 size={17} aria-hidden="true" />}
                    >
                      {t('voice.listenGuide')}
                    </Button>
                  </div>
                </div>
              )}

              {messages.length === 0 && Array.isArray(suggestions) && suggestions.length > 0 && (
                <div className="voice-suggestions">
                  {suggestions.map((command) => (
                    <button
                      type="button"
                      key={command}
                      disabled={processing || listening}
                      onClick={() => void sendMessageToAssistant(command)}
                    >
                      {command}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((message) => (
                <div className={message.sender === 'user' ? 'voice-turn is-user' : 'voice-turn'} key={message.id}>
                  <div className="voice-bubble" lang={message.language}>
                    {message.markdown ? (
                      <Suspense fallback={<p className="whitespace-pre-wrap">{message.text}</p>}>
                        <VoiceMarkdown text={message.text} />
                      </Suspense>
                    ) : (
                      <p className="whitespace-pre-wrap">{message.text}</p>
                    )}
                    {message.executedTools && message.executedTools.length > 0 && (
                      <details className="voice-actions">
                        <summary>{t('voice.toolsUsed')}</summary>
                        <ul lang="en">
                          {message.executedTools.map((tool, index) => (
                            <li key={tool + index}>{tool}</li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>

                  {message.pendingConfirmation && (
                    <div className="voice-confirmation">
                      <p className="text-sm font-semibold">{t('voice.confirmAction')}</p>
                      <p className="text-sm" lang="en">{message.pendingConfirmation.summary}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          variant="primary"
                          leftIcon={<CheckCircle2 size={16} aria-hidden="true" />}
                          onClick={() => handleConfirmPendingAction(message.id, message.pendingConfirmation!)}
                        >
                          {t('voice.confirmAction')}
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setMessages((previous) =>
                            previous.map((item) => item.id === message.id ? { ...item, pendingConfirmation: undefined } : item)
                          )}
                        >
                          {t('voice.cancel')}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}

              {processing && (
                <p className="voice-processing" aria-hidden="true">
                  <Loader2 className="motion-safe:animate-spin shrink-0" size={16} />
                  {t('voice.processing')}
                </p>
              )}
            </div>

            <footer className="voice-footer">
              {micError && <p role="alert" className="voice-notice">{micError}</p>}

              <div className="voice-footer-status">
                <div className="voice-status" role="status">
                  {listening ? (
                    <>
                      <span className="voice-wave" aria-hidden="true"><i /><i /><i /><i /></span>
                      {t('voice.listening')}
                    </>
                  ) : processing ? t('voice.processing') : speaking ? t('voice.speaking') : t('voice.tapToSpeak')}
                </div>
                {processing ? (
                  <IconButton label={t('voice.cancel')} variant="ghost" onClick={cancelRequest}>
                    <Square size={17} aria-hidden="true" />
                  </IconButton>
                ) : speaking ? (
                  <IconButton label={t('voice.stop')} variant="ghost" onClick={stopPlayback}>
                    <Square size={17} aria-hidden="true" />
                  </IconButton>
                ) : lastAssistant && (
                  <IconButton
                    label={t('voice.replay')}
                    variant="ghost"
                    disabled={listening || processing}
                    onClick={() => void speakResponse(lastAssistant, true)}
                  >
                    <RotateCcw size={18} aria-hidden="true" />
                  </IconButton>
                )}
              </div>

              <form
                className="voice-composer"
                onSubmit={(event) => {
                  event.preventDefault();
                  void sendMessageToAssistant(inputText);
                }}
              >
                <button
                  type="button"
                  onClick={listening ? stopListening : startListening}
                  aria-label={listening ? t('voice.stop') : t('voice.tapToSpeak')}
                  aria-pressed={listening}
                  disabled={processing}
                  className={listening ? 'voice-mic is-recording' : 'voice-mic'}
                >
                  {listening ? <MicOff size={22} aria-hidden="true" /> : <Mic size={22} aria-hidden="true" />}
                </button>
                <input
                  type="text"
                  value={inputText}
                  maxLength={1000}
                  onChange={(event) => setInputText(event.target.value)}
                  placeholder={t('voice.typePlaceholder')}
                  aria-label={t('voice.typePlaceholder')}
                  enterKeyHint="send"
                />
                <button
                  type="submit"
                  className="voice-send"
                  disabled={processing || listening || !inputText.trim()}
                  aria-label={t('voice.send')}
                >
                  {processing ? <Loader2 className="motion-safe:animate-spin" size={21} aria-hidden="true" /> : <Send size={21} aria-hidden="true" />}
                </button>
              </form>
            </footer>
          </div>
        </dialog>
      )}
    </>
  );
}
