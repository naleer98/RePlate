import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Clock, MapPin, Leaf, AlertTriangle, Languages, Utensils } from 'lucide-react';
import type { Donation, LanguageCode } from '@shared/types';
import { formatColomboDateTime, apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useApp } from '@/contexts/AppContext';

interface FoodCardProps {
  donation: Donation & { distanceKm?: number | null };
  onRequestClick?: (donation: Donation) => void;
  showStatus?: boolean;
}

export function FoodCard({ donation, onRequestClick, showStatus = false }: FoodCardProps) {
  const { t, i18n } = useTranslation();
  const { systemStatus } = useApp();
  const currentLang = (i18n.language as LanguageCode) || 'en';
  const [translatedDesc, setTranslatedDesc] = useState<string | null>(
    donation.localizedDescriptions?.[currentLang] || null
  );
  const [showOriginal, setShowOriginal] = useState(false);
  const [translating, setTranslating] = useState(false);

  const displayDescription =
    !showOriginal && currentLang !== 'en'
      ? translatedDesc || donation.localizedDescriptions?.[currentLang] || donation.description
      : donation.description;

  const handleDynamicTranslate = async () => {
    if (currentLang === 'en') return;
    setTranslating(true);
    try {
      const res = await apiFetch<{ translatedText: string }>('/api/ai/translate', {
        method: 'POST',
        body: JSON.stringify({
          text: donation.description,
          targetLanguage: currentLang,
          donationId: donation.id,
        }),
      });
      setTranslatedDesc(res.translatedText);
      setShowOriginal(false);
    } catch {
      // Keep original text cleanly
    } finally {
      setTranslating(false);
    }
  };

  return (
    <article className="surface-card overflow-hidden flex flex-col justify-between transition-shadow hover:shadow-raised">
      <div>
        <div className="relative h-48 bg-[#EAF4E5]">
          <img
            src={donation.imageUrls[0] || '/images/sri-lankan-rice-curry.jpg'}
            alt={donation.foodName}
            loading="lazy"
            className="w-full h-full object-cover"
          />
          <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-xs font-semibold text-[#205B32] border border-[#E3E9E2]">
              <Utensils className="w-3 h-3" aria-hidden="true" />
              {donation.category}
            </span>
            {donation.isVegetarian && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EAF4E5] px-2.5 py-1 text-xs font-semibold text-[#16803D] border border-[#C9DEC0]">
                <Leaf className="w-3 h-3" aria-hidden="true" />
                {t('food.vegetarian')}
              </span>
            )}
          </div>
          {donation.isDemo && (
            <span className="absolute top-3 right-3 rounded-full bg-[#FFF8EC]/95 px-2.5 py-0.5 text-[11px] font-semibold text-[#B45309] border border-[#F5A623]/40">
              Demo
            </span>
          )}
        </div>

        <div className="p-4 sm:p-5">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-bold text-ink line-clamp-2">
              <Link to={`/food/${donation.id}`} className="hover:text-[#205B32] hover:underline">
                {donation.foodName}
              </Link>
            </h3>
            {showStatus && <StatusBadge status={donation.status} />}
          </div>

          <p className="mt-1 text-xs font-medium text-[#66736A]">
            {donation.donorOrganization || donation.donorName}
          </p>

          <p className="mt-2.5 text-sm text-[#172B22]/90 line-clamp-2 leading-relaxed">
            {displayDescription}
          </p>

          {currentLang !== 'en' && (
            <div className="mt-1.5 flex items-center gap-2">
              {systemStatus.geminiVerified && !translatedDesc && (
                <button
                  type="button"
                  onClick={handleDynamicTranslate}
                  disabled={translating}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#205B32] hover:underline cursor-pointer"
                >
                  <Languages className="w-3.5 h-3.5" aria-hidden="true" />
                  {translating ? t('common.loading') : 'Translate'}
                </button>
              )}
              {(translatedDesc || donation.localizedDescriptions?.[currentLang]) && (
                <button
                  type="button"
                  onClick={() => setShowOriginal((v) => !v)}
                  className="text-xs text-[#66736A] underline cursor-pointer"
                >
                  {showOriginal ? 'Show translated' : t('food.viewOriginal')}
                </button>
              )}
            </div>
          )}

          <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs">
            <div className="rounded-xl bg-[#FFF8EC] px-3 py-2 border border-[#E3E9E2]">
              <dt className="text-[#66736A]">Available</dt>
              <dd className="font-bold text-[#205B32] mt-0.5">
                {donation.remainingQuantity} {donation.unit}
              </dd>
            </div>
            <div className="rounded-xl bg-[#FFF8EC] px-3 py-2 border border-[#E3E9E2]">
              <dt className="text-[#66736A]">Portions</dt>
              <dd className="font-bold text-[#172B22] mt-0.5">
                {donation.portions} {t('food.portions')}
              </dd>
            </div>
          </dl>

          <div className="mt-3.5 space-y-1.5 text-xs text-[#66736A]">
            <div className="flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#205B32] shrink-0" aria-hidden="true" />
              <span className="truncate">
                {donation.location.generalArea}
                {donation.distanceKm !== null && donation.distanceKm !== undefined
                  ? ` · ${donation.distanceKm} km`
                  : ''}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#B45309] shrink-0" aria-hidden="true" />
              <span>
                {t('food.deadline')}: {formatColomboDateTime(donation.safety.collectionDeadline)}
              </span>
            </div>
            {donation.safety.knownAllergens.length > 0 && (
              <div className="flex items-center gap-1.5 text-[#B45309]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {t('food.allergens')}: {donation.safety.knownAllergens.join(', ')}
                </span>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1 flex items-center gap-2">
        {onRequestClick ? (
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => onRequestClick(donation)}
          >
            {t('food.requestFood')}
          </Button>
        ) : (
          <Link to={`/food/${donation.id}`} className="w-full">
            <Button variant="primary" size="md" className="w-full">
              {t('food.requestFood')}
            </Button>
          </Link>
        )}
      </div>
    </article>
  );
}
