import React, { useId } from 'react';
import { useTranslation } from 'react-i18next';
import { Globe } from 'lucide-react';
import { setAppLanguage } from '@/i18n';
import type { LanguageCode } from '@shared/types';

interface LanguageSelectorProps {
  compact?: boolean;
  onLanguageChanged?: (lang: LanguageCode) => void;
  className?: string;
}

const LANGUAGES: Array<{ code: LanguageCode; label: string; native: string }> = [
  { code: 'en', label: 'English', native: 'English' },
  { code: 'ta', label: 'Tamil', native: 'தமிழ்' },
  { code: 'si', label: 'Sinhala', native: 'සිංහල' },
];

export function LanguageSelector({ compact = false, onLanguageChanged, className = '' }: LanguageSelectorProps) {
  const { t, i18n } = useTranslation();
  const selectId = useId();
  const current = (i18n.language as LanguageCode) || 'en';

  const handleSelect = (code: LanguageCode) => {
    setAppLanguage(code);
    onLanguageChanged?.(code);
  };

  if (compact) {
    return (
      <div className={`inline-flex max-w-full flex-wrap items-center gap-1 rounded-xl border border-border-soft bg-[#F5F8F2] p-1 ${className}`} role="group" aria-label={t('nav.language')}>
        {LANGUAGES.map((l) => {
          const active = current === l.code;
          return (
            <button
              key={l.code}
              lang={l.code}
              type="button"
              onClick={() => handleSelect(l.code)}
              aria-pressed={active}
              className={`min-h-9 px-3 py-1 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                active ? 'bg-forest text-white shadow-sm' : 'text-ink hover:bg-tint-green'
              }`}
            >
              {l.native}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div className={`inline-flex min-w-0 max-w-full items-center gap-1.5 ${className}`}>
      <Globe className="w-4 h-4 text-[#205B32] shrink-0 hidden sm:block" aria-hidden="true" />
      <label htmlFor={selectId} className="sr-only">
        {t('nav.language')}
      </label>
      <select
        id={selectId}
        value={current}
        onChange={(e) => handleSelect(e.target.value as LanguageCode)}
        className="min-h-[44px] min-w-0 rounded-xl border border-[#E3E9E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172B22] cursor-pointer focus:border-[#205B32] sm:px-3 sm:text-sm"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.native}
          </option>
        ))}
      </select>
    </div>
  );
}
