import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { ApiError, apiFetch, getStoredToken, setStoredToken } from '@/lib/api';
import { setAppLanguage } from '@/i18n';
import type { LanguageCode, UserProfile } from '@shared/types';
import type { GoogleRegistration } from '@/lib/firebase';

export interface SystemStatus {
  geminiConfigured: boolean;
  geminiVerified: boolean;
  geminiModel?: string;
  geminiErrorCode?: string;
  geminiErrorMessage?: string;
  firebaseConfigured: boolean;
  firebaseAuthError?: string;
  mapsConfigured: boolean;
}

export interface AccessibilityPrefs {
  highContrast: boolean;
  fontScale: 'normal' | 'large' | 'xlarge';
  reducedMotion: boolean;
}

interface AppContextValue {
  user: UserProfile | null;
  authLoading: boolean;
  initialized: boolean;
  initError: string | null;
  retryInit: () => Promise<void>;
  systemStatus: SystemStatus;
  refreshSystemStatus: (signal?: AbortSignal) => Promise<void>;
  isOnline: boolean;
  unreadNotifications: number;
  refreshNotificationsCount: () => Promise<void>;
  login: (email: string, password: string) => Promise<UserProfile>;
  loginWithGoogle: (idToken: string, password?: string) => Promise<UserProfile>;
  googleRegistration: GoogleRegistration | null;
  setGoogleRegistration: (identity: GoogleRegistration | null) => void;
  demoLogin: (userId: string) => Promise<UserProfile>;
  register: (payload: Record<string, unknown>) => Promise<UserProfile>;
  logout: () => void;
  refreshUser: () => Promise<void>;
  voiceOpen: boolean;
  setVoiceOpen: (open: boolean) => void;
  voiceDraftDonation: Record<string, unknown> | null;
  setVoiceDraftDonation: (draft: Record<string, unknown> | null) => void;
  accessibility: AccessibilityPrefs;
  updateAccessibility: (prefs: Partial<AccessibilityPrefs>) => void;
}

const ACCESSIBILITY_KEY = 'replate_accessibility';

const AppContext = createContext<AppContextValue | null>(null);

function loadAccessibility(): AccessibilityPrefs {
  try {
    const raw = localStorage.getItem(ACCESSIBILITY_KEY);
    if (raw) return JSON.parse(raw) as AccessibilityPrefs;
  } catch {
    // ignore
  }
  return { highContrast: false, fontScale: 'normal', reducedMotion: false };
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [googleRegistration, setGoogleRegistration] = useState<GoogleRegistration | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [systemStatus, setSystemStatus] = useState<SystemStatus>({
    geminiConfigured: false,
    geminiVerified: false,
    firebaseConfigured: false,
    mapsConfigured: false,
  });
  const [isOnline, setIsOnline] = useState<boolean>(typeof navigator !== 'undefined' ? navigator.onLine : true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voiceDraftDonation, setVoiceDraftDonation] = useState<Record<string, unknown> | null>(null);
  const [accessibility, setAccessibility] = useState<AccessibilityPrefs>(loadAccessibility);

  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute('data-high-contrast', String(accessibility.highContrast));
    html.setAttribute('data-font-scale', accessibility.fontScale);
    html.setAttribute('data-reduced-motion', String(accessibility.reducedMotion));
    try {
      localStorage.setItem(ACCESSIBILITY_KEY, JSON.stringify(accessibility));
    } catch {
      // ignore
    }
  }, [accessibility]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshNotificationsCount = useCallback(async () => {
    if (!getStoredToken()) {
      setUnreadNotifications(0);
      return;
    }
    try {
      const res = await apiFetch<{ unreadCount: number }>('/api/notifications');
      setUnreadNotifications(res.unreadCount);
    } catch {
      // ignore
    }
  }, []);

  const refreshSystemStatus = useCallback(async (signal?: AbortSignal) => {
    const health = await apiFetch<SystemStatus>('/api/health', { skipAuth: true, signal });
    if (!signal?.aborted) setSystemStatus(health);
  }, []);

  const initializeApp = useCallback(async () => {
    setAuthLoading(true);
    setInitError(null);
    try {
      await refreshSystemStatus();

      const token = getStoredToken();
      if (token) {
        try {
          const me = await apiFetch<{ user: UserProfile }>('/api/auth/me');
          setUser(me.user);
          if (me.user.preferredLanguage) {
            setAppLanguage(me.user.preferredLanguage);
          }
          if (me.user.accessibility) {
            setAccessibility(me.user.accessibility);
          }
          await refreshNotificationsCount();
        } catch (err) {
          if (!(err instanceof ApiError) || (err.status !== 401 && err.status !== 403)) throw err;
          setStoredToken(null);
          setUser(null);
        }
      }
      setInitialized(true);
    } catch (err) {
      setInitError(err instanceof Error ? err.message : 'Initialization failed');
      setInitialized(true);
    } finally {
      setAuthLoading(false);
    }
  }, [refreshNotificationsCount, refreshSystemStatus]);

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  const startSession = async (endpoint: string, payload: Record<string, unknown>) => {
    const res = await apiFetch<{ token: string; user: UserProfile }>(endpoint, {
      method: 'POST',
      body: JSON.stringify(payload),
      skipAuth: true,
    });
    setStoredToken(res.token);
    setGoogleRegistration(null);
    setUser(res.user);
    setAppLanguage(res.user.preferredLanguage);
    if (res.user.accessibility) setAccessibility(res.user.accessibility);
    await refreshNotificationsCount();
    return res.user;
  };

  const login = (email: string, password: string) => startSession('/api/auth/login', { email, password });
  const loginWithGoogle = (idToken: string, password?: string) => startSession('/api/auth/google', { idToken, password });
  const demoLogin = (userId: string) => startSession('/api/auth/demo-login', { userId });
  const register = (payload: Record<string, unknown>) => startSession('/api/auth/register', payload);

  const logout = () => {
    if (getStoredToken()) {
      void apiFetch('/api/auth/logout', { method: 'POST', keepalive: true }).catch(() => undefined);
    }
    setStoredToken(null);
    setGoogleRegistration(null);
    setVoiceDraftDonation(null);
    setVoiceOpen(false);
    setUser(null);
    setUnreadNotifications(0);
  };

  const refreshUser = async () => {
    if (!getStoredToken()) return;
    const me = await apiFetch<{ user: UserProfile }>('/api/auth/me');
    setUser(me.user);
    await refreshNotificationsCount();
  };

  const updateAccessibility = (prefs: Partial<AccessibilityPrefs>) => {
    setAccessibility((prev) => {
      const next = { ...prev, ...prefs };
      if (getStoredToken()) {
        apiFetch('/api/auth/me', {
          method: 'PATCH',
          body: JSON.stringify({ accessibility: next }),
        }).catch(() => undefined);
      }
      return next;
    });
  };

  return (
    <AppContext.Provider
      value={{
        user,
        authLoading,
        initialized,
        initError,
        retryInit: initializeApp,
        systemStatus,
        refreshSystemStatus,
        isOnline,
        unreadNotifications,
        refreshNotificationsCount,
        login,
        loginWithGoogle,
        googleRegistration,
        setGoogleRegistration,
        demoLogin,
        register,
        logout,
        refreshUser,
        voiceOpen,
        setVoiceOpen,
        voiceDraftDonation,
        setVoiceDraftDonation,
        accessibility,
        updateAccessibility,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
