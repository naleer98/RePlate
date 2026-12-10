import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  ArrowRight,
  Camera,
  Sparkles,
  TrendingDown,
  Mic,
  Languages,
  Clock,
  ShieldCheck,
  HeartHandshake,
  Truck,
  Globe2,
  ChevronDown,
} from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { FoodCard } from '@/components/FoodCard';
import { SkeletonCard } from '@/components/ui/FeedbackStates';
import { useApp } from '@/contexts/AppContext';
import type { Donation, PublicStats } from '@shared/types';

export function HomePage() {
  const { t } = useTranslation();
  const { user, setVoiceOpen } = useApp();
  const [stats, setStats] = useState<PublicStats | null>(null);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [loading, setLoading] = useState(true);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    Promise.all([
      apiFetch<{ stats: PublicStats }>('/api/analytics/public', { skipAuth: true }),
      apiFetch<{ donations: Donation[] }>('/api/donations', { skipAuth: true }),
    ])
      .then(([analyticsRes, donationsRes]) => {
        setStats(analyticsRes.stats);
        setDonations(donationsRes.donations.slice(0, 6));
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const faqs = [
    {
      q: 'How does RePlate protect food safety?',
      a: 'Every donation requires a mandatory donor safety declaration covering preparation time, storage conditions, packaging, known allergens, and strict collection and safe-use deadlines. Expired listings are automatically hidden.',
    },
    {
      q: 'Can RePlate AI verify if food is safe to eat from a photo?',
      a: 'No. Gemini AI only suggests dish names, categories, and trilingual descriptions to save donors time. RePlate never relies on AI photos for safety verification and does not replace professional food safety inspection.',
    },
    {
      q: 'Which languages are supported?',
      a: 'RePlate supports English, Tamil (தமிழ்), and Sinhala (සිංහල) across the entire interface and the RePlate Voice Assistant.',
    },
    {
      q: 'How do charities and volunteers join?',
      a: 'Register and select Food Receiver or Delivery Volunteer. Organizations and volunteers undergo verification review by RePlate administrators before receiving full operational access.',
    },
  ];

  const sdgs = [
    { code: 'SDG 2', title: 'Zero Hunger', desc: 'Directing safe surplus meals to vulnerable communities across Sri Lanka.' },
    { code: 'SDG 10', title: 'Reduced Inequalities', desc: 'Voice-first trilingual access in English, Tamil, and Sinhala.' },
    { code: 'SDG 12', title: 'Responsible Consumption', desc: 'Surplus tracking and waste prediction for hospitality and retail.' },
    { code: 'SDG 13', title: 'Climate Action', desc: 'Diverting edible food from landfills to reduce estimated methane emissions.' },
    { code: 'SDG 17', title: 'Partnerships', desc: 'Connecting restaurants, charities, volunteers, and civic networks.' },
  ];

  return (
    <div className="space-y-16 pb-12">
      {/* Hero Section */}
      <section className="border-b border-border-soft bg-linear-to-br from-white via-white to-[#EEF5E9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          <div className="lg:col-span-6 space-y-6">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#EAF4E5] border border-[#C9DEC0] px-3.5 py-1.5 text-xs font-semibold text-[#205B32]">
              <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
              {t('hero.badge')}
            </span>

            <h1 className="text-[clamp(2rem,1.35rem+2.35vw,3.4rem)] font-bold leading-[1.3] text-balance text-ink">
              {t('hero.title')}
            </h1>

            <p className="text-base sm:text-lg text-[#66736A] leading-relaxed max-w-xl">
              {t('hero.subtitle')}
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link to={user?.role === 'donor' ? '/donor/create' : '/register?role=donor'}>
                <Button variant="primary" size="lg" rightIcon={<ArrowRight className="w-4 h-4" />}>
                  {t('hero.ctaDonate')}
                </Button>
              </Link>
              <Link to="/find-food">
                <Button variant="secondary" size="lg">
                  {t('hero.ctaFind')}
                </Button>
              </Link>
              <Button
                variant="accent"
                size="lg"
                leftIcon={<Mic className="w-4 h-4" />}
                onClick={() => setVoiceOpen(true)}
              >
                {t('hero.ctaVoice')}
              </Button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="overflow-hidden rounded-3xl border border-white bg-cream shadow-raised">
              <img
                src="/images/hero-community-food.jpg"
                alt="Sri Lankan chef neatly packing fresh surplus meals into hygienic containers for community sharing"
                className="w-full h-[280px] sm:h-[380px] object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Real Database-Generated Impact Statistics */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6" aria-labelledby="impact-stats-heading">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <h2 id="impact-stats-heading" className="section-title text-[#172B22]">
            {t('nav.ourImpact')}
          </h2>
          {stats?.includesDemoData && (
            <span className="inline-flex items-center rounded-full bg-[#FFF8EC] border border-[#F5A623]/50 px-3 py-1 text-xs font-semibold text-[#B45309]">
              {t('stats.demoBadge')}
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {[
            { label: t('stats.foodRescued'), value: stats ? `${stats.totalFoodRescuedKg} kg` : '—' },
            { label: t('stats.mealsDistributed'), value: stats ? String(stats.confirmedMealsDistributed) : '—' },
            { label: t('stats.completedDonations'), value: stats ? String(stats.completedDonations) : '—' },
            { label: t('stats.activeDonors'), value: stats ? String(stats.activeDonors) : '—' },
            { label: t('stats.communitiesSupported'), value: stats ? String(stats.communitiesSupported) : '—' },
            { label: t('stats.activeVolunteers'), value: stats ? String(stats.activeVolunteers) : '—' },
          ].map((stat, idx) => (
            <div key={idx} className="surface-card p-4 sm:p-5">
              <p className="text-2xl sm:text-3xl font-bold text-[#205B32]">{stat.value}</p>
              <p className="mt-1 text-xs font-medium text-[#66736A]">{stat.label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Available Food Near You */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6" aria-labelledby="available-food-heading">
        <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
          <div>
            <h2 id="available-food-heading" className="section-title text-[#172B22]">
              {t('food.availableNearYou')}
            </h2>
            <p className="text-sm text-[#66736A] mt-1">{t('food.safetyNote')}</p>
          </div>
          <Link to="/find-food">
            <Button variant="outline" size="sm" rightIcon={<ArrowRight className="w-4 h-4" />}>
              View All
            </Button>
          </Link>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {donations.map((d) => (
              <FoodCard key={d.id} donation={d} />
            ))}
          </div>
        )}
      </section>

      {/* How RePlate Works */}
      <section className="bg-white border-y border-[#E3E9E2] py-14" aria-labelledby="how-works-heading">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="max-w-2xl mb-8">
            <h2 id="how-works-heading" className="section-title text-[#172B22]">
              {t('howItWorks.title')}
            </h2>
            <p className="text-sm sm:text-base text-[#66736A] mt-2">{t('howItWorks.subtitle')}</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[
              { title: t('howItWorks.step1Title'), desc: t('howItWorks.step1Desc'), Icon: HeartHandshake },
              { title: t('howItWorks.step2Title'), desc: t('howItWorks.step2Desc'), Icon: Sparkles },
              { title: t('howItWorks.step3Title'), desc: t('howItWorks.step3Desc'), Icon: Truck },
              { title: t('howItWorks.step4Title'), desc: t('howItWorks.step4Desc'), Icon: ShieldCheck },
            ].map((step, idx) => (
              <div key={idx} className="rounded-2xl border border-[#E3E9E2] bg-[#FFF8EC]/60 p-5 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#EAF4E5] text-[#205B32] flex items-center justify-center">
                  <step.Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <h3 className="font-bold text-base text-[#172B22]">{step.title}</h3>
                <p className="text-sm text-[#66736A] leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* AI-Powered Features */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6" aria-labelledby="ai-features-heading">
        <div className="max-w-2xl mb-8">
          <h2 id="ai-features-heading" className="section-title text-[#172B22]">
            {t('aiFeatures.title')}
          </h2>
          <p className="text-sm sm:text-base text-[#66736A] mt-2">{t('aiFeatures.subtitle')}</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            { title: t('aiFeatures.scannerTitle'), desc: t('aiFeatures.scannerDesc'), Icon: Camera },
            { title: t('aiFeatures.matchingTitle'), desc: t('aiFeatures.matchingDesc'), Icon: Sparkles },
            { title: t('aiFeatures.predictionTitle'), desc: t('aiFeatures.predictionDesc'), Icon: TrendingDown },
            { title: t('aiFeatures.voiceTitle'), desc: t('aiFeatures.voiceDesc'), Icon: Mic },
            { title: t('aiFeatures.translationTitle'), desc: t('aiFeatures.translationDesc'), Icon: Languages },
            { title: t('aiFeatures.priorityTitle'), desc: t('aiFeatures.priorityDesc'), Icon: Clock },
          ].map((feat, idx) => (
            <div key={idx} className="surface-card p-5 space-y-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#FFF8EC] border border-[#F5A623]/30 text-[#B45309] flex items-center justify-center">
                <feat.Icon className="w-5 h-5" aria-hidden="true" />
              </div>
              <h3 className="font-bold text-base text-[#172B22]">{feat.title}</h3>
              <p className="text-sm text-[#66736A] leading-relaxed">{feat.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Become a Donor / Volunteer CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-3xl bg-[#205B32] text-white p-7 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-2xl font-bold">Become a Food Donor</h2>
            <p className="mt-2 text-sm text-white/85 leading-relaxed">
              Restaurants, hotels, bakeries, supermarkets, and households across Sri Lanka can safely redirect edible surplus to verified local communities.
            </p>
          </div>
          <div>
            <Link to="/register?role=donor">
              <Button variant="accent" size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Register as Donor
              </Button>
            </Link>
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-8 flex flex-col justify-between gap-5">
          <div>
            <h2 className="section-title text-[#172B22]">Become a Delivery Volunteer</h2>
            <p className="mt-2 text-sm text-[#66736A] leading-relaxed">
              Help bridge the last mile between donors and care homes using verified pickup and delivery confirmation codes.
            </p>
          </div>
          <div>
            <Link to="/volunteer">
              <Button variant="primary" size="md" rightIcon={<ArrowRight className="w-4 h-4" />}>
                Join Volunteer Network
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* UN SDGs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6">
        <h2 className="section-title text-[#172B22] mb-5">Supporting UN Sustainable Development Goals</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {sdgs.map((sdg) => (
            <div key={sdg.code} className="surface-card p-4">
              <span className="inline-block text-xs font-bold text-[#205B32] bg-[#EAF4E5] px-2.5 py-1 rounded-full">
                {sdg.code}
              </span>
              <h3 className="mt-2.5 text-sm font-bold text-[#172B22]">{sdg.title}</h3>
              <p className="mt-1 text-xs text-[#66736A] leading-relaxed">{sdg.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FAQ */}
      <section className="max-w-4xl mx-auto px-4 sm:px-6">
        <h2 className="section-title text-[#172B22] mb-5">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {faqs.map((item, idx) => {
            const open = openFaq === idx;
            return (
              <div key={idx} className="surface-card overflow-hidden">
                <button
                  type="button"
                  onClick={() => setOpenFaq(open ? null : idx)}
                  aria-expanded={open}
                  className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 font-semibold text-sm sm:text-base text-[#172B22] cursor-pointer"
                >
                  <span>{item.q}</span>
                  <ChevronDown className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
                </button>
                {open && <div className="px-5 pb-4 text-sm text-[#66736A] leading-relaxed">{item.a}</div>}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
