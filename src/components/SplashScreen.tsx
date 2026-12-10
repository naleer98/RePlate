import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Loader2, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandLogo } from '@/components/ui/BrandLogo';
import { Button } from '@/components/ui/Button';
import { LanguageSelector } from '@/components/ui/LanguageSelector';
import { useApp } from '@/contexts/AppContext';

export const SPLASH_SESSION_KEY = 'replate_splash_seen';

export function SplashScreen({ onComplete }: { onComplete: () => void }) {
  const { t, i18n } = useTranslation();
  const { initialized, authLoading, initError, retryInit, systemStatus, accessibility } = useApp();
  const [minIntroElapsed, setMinIntroElapsed] = useState(false);
  const [exiting, setExiting] = useState(false);
  const userInteractedRef = useRef(false);

  const dismiss = () => {
    try {
      sessionStorage.setItem(SPLASH_SESSION_KEY, '1');
    } catch {
      // ignore
    }
    setExiting(true);
    const delay = accessibility.reducedMotion ? 10 : 260;
    window.setTimeout(onComplete, delay);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setMinIntroElapsed(true);
    }, accessibility.reducedMotion ? 600 : 2200);
    return () => window.clearTimeout(timer);
  }, [accessibility.reducedMotion]);

  useEffect(() => {
    if (initialized && !authLoading && !initError && minIntroElapsed && !userInteractedRef.current) {
      dismiss();
    }
  }, [initialized, authLoading, initError, minIntroElapsed]);

  const handleSkip = () => {
    if (!initialized && !initError) return;
    dismiss();
  };

  const handleGetStarted = () => {
    dismiss();
  };

  const showTranslatedTagline = i18n.language === 'ta' || i18n.language === 'si';

  return (
    <div
      role="region"
      aria-label="RePlate Welcome Screen"
      className={`fixed inset-0 z-50 flex flex-col justify-between bg-[#FFF8EC] px-5 py-6 sm:px-10 sm:py-8 transition-opacity duration-300 ${
        exiting ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Top Bar: Skip Button */}
      <div className="flex items-center justify-end w-full max-w-5xl mx-auto">
        <button
          type="button"
          onClick={handleSkip}
          disabled={!initialized && !initError}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl text-sm font-semibold text-[#205B32] hover:bg-[#EAF4E5] transition-colors cursor-pointer disabled:opacity-50"
        >
          <span>{t('splash.skip')}</span>
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      {/* Centre Brand & Message */}
      <div className="flex flex-col items-center text-center max-w-xl mx-auto my-auto py-4">
        <div className="animate-logo-entrance rounded-3xl bg-white p-4 sm:p-6 shadow-sm border border-[#E3E9E2]">
          <BrandLogo size="xl" />
        </div>

        {showTranslatedTagline && (
          <p className="mt-4 text-sm sm:text-base font-semibold text-[#205B32]">
            {t('brand.tagline')}
          </p>
        )}

        <h1 className="mt-6 text-xl sm:text-2xl font-bold text-[#172B22] tracking-tight">
          {t('splash.headline')}
        </h1>
        <p className="mt-2 text-sm sm:text-base text-[#66736A]">
          {t('splash.subheadline')}
        </p>

        {initError && (
          <div
            role="alert"
            className="mt-5 w-full rounded-2xl border border-[#FECACA] bg-white p-4 text-left"
          >
            <p className="text-sm text-[#DC2626] font-medium">{t('splash.initError')}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  userInteractedRef.current = true;
                  retryInit();
                }}
                leftIcon={<RefreshCw className="w-4 h-4" />}
              >
                {t('splash.retry')}
              </Button>
              <Button variant="outline" size="sm" onClick={handleGetStarted}>
                {t('splash.getStarted')}
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="flex flex-col items-center gap-4 w-full max-w-md mx-auto">
        {!initialized && (
          <div className="inline-flex items-center gap-2 text-sm font-medium text-[#205B32]" role="status">
            <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            <span>{t('splash.loading')}</span>
          </div>
        )}

        <div className="flex flex-col sm:flex-row items-center gap-3 w-full justify-center">
          <Button
            variant="primary"
            size="lg"
            onClick={handleGetStarted}
            rightIcon={<ArrowRight className="w-4 h-4" />}
            className="w-full sm:w-auto min-w-[200px]"
          >
            {t('splash.getStarted')}
          </Button>
        </div>

        <LanguageSelector
          compact
          onLanguageChanged={() => {
            userInteractedRef.current = true;
          }}
        />

        {systemStatus.geminiVerified && (
          <p className="text-xs text-[#66736A] tracking-wide">{t('brand.poweredBy')}</p>
        )}
      </div>
    </div>
  );
}
