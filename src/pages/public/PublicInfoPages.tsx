import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ShieldCheck, Truck, Heart, HelpCircle, Search } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SearchField } from '@/components/ui/FormControls';
import { FoodCard } from '@/components/FoodCard';
import { apiFetch } from '@/lib/api';
import type { Donation } from '@shared/types';

export function AboutPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-4">
        <h1 className="page-title text-[#205B32]">About RePlate</h1>
        <p className="text-base text-[#172B22] leading-relaxed">
          RePlate (“Less Waste. Less Hunger.”) is an AI-powered food rescue and redistribution platform built for Sri Lanka and designed for future international scale.
        </p>
        <p className="text-sm text-[#66736A] leading-relaxed">
          Every day, edible surplus food from hotels, restaurants, bakeries, supermarkets, and households goes to waste while community kitchens, children’s homes, elderly homes, and families face rising food insecurity. RePlate connects donors, receivers, and volunteers using Google Gemini multimodal AI, smart safety-first matching, and an accessible trilingual voice assistant in English, Tamil, and Sinhala.
        </p>
      </div>
    </div>
  );
}

export function HowItWorksPage() {
  const { t } = useTranslation();
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-6">
        <h1 className="page-title text-[#205B32]">{t('howItWorks.title')}</h1>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {[
            { title: t('howItWorks.step1Title'), desc: t('howItWorks.step1Desc') },
            { title: t('howItWorks.step2Title'), desc: t('howItWorks.step2Desc') },
            { title: t('howItWorks.step3Title'), desc: t('howItWorks.step3Desc') },
            { title: t('howItWorks.step4Title'), desc: t('howItWorks.step4Desc') },
          ].map((s, i) => (
            <div key={i} className="rounded-2xl bg-[#FFF8EC] border border-[#E3E9E2] p-5">
              <h2 className="font-bold text-lg text-[#172B22]">{s.title}</h2>
              <p className="mt-2 text-sm text-[#66736A] leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BecomeVolunteerPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-[#EAF4E5] text-[#205B32] flex items-center justify-center">
          <Truck className="w-6 h-6" />
        </div>
        <h1 className="page-title text-[#172B22]">Become a RePlate Delivery Volunteer</h1>
        <p className="text-sm sm:text-base text-[#66736A] leading-relaxed">
          Volunteers transport verified surplus meals from donor kitchens to charities and community centres using clean, time-sensitive routing and pickup/delivery verification codes.
        </p>
        <ul className="list-disc pl-5 text-sm text-[#172B22] space-y-1.5">
          <li>Accept or decline nearby delivery tasks based on your availability.</li>
          <li>Respect food temperature, hygiene, and collection deadlines.</li>
          <li>Verify handoffs with one-time pickup and delivery codes.</li>
        </ul>
        <Link to="/register?role=volunteer" className="inline-block">
          <Button variant="primary" size="lg">Register as Volunteer</Button>
        </Link>
      </div>
    </div>
  );
}

export function SafetyGuidelinesPage() {
  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-5">
        <div className="flex items-center gap-3">
          <ShieldCheck className="w-8 h-8 text-[#205B32]" />
          <h1 className="page-title text-[#172B22]">Food Safety Guidelines</h1>
        </div>
        <p className="text-sm text-[#66736A] leading-relaxed">
          RePlate enforces mandatory donor safety declarations and automated expiry filtering. RePlate does not replace professional food safety inspection or local public health compliance.
        </p>
        <div className="space-y-3 text-sm text-[#172B22]">
          <p><strong>1. Mandatory Declarations:</strong> Donors must declare preparation date/time, storage conditions, packaging, ingredients, and known allergens.</p>
          <p><strong>2. Strict Deadlines:</strong> Donations automatically expire and are hidden from requests once collection or safe-use deadlines are reached.</p>
          <p><strong>3. AI Limitations:</strong> AI Food Scanner assists with descriptions and categorization only — AI never certifies food safety or allergen absence.</p>
          <p><strong>4. Incident Reporting:</strong> Receivers and volunteers can flag any spoilage or packaging concern for immediate administrator review.</p>
        </div>
      </div>
    </div>
  );
}

export function LegalAndContactPage({ mode }: { mode: 'privacy' | 'terms' | 'contact' | 'faq' | 'help' }) {
  if (mode === 'contact') {
    return (
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-4">
          <h1 className="page-title text-[#205B32]">Contact RePlate</h1>
          <p className="text-sm text-[#66736A]">
            For competition evaluation, food safety inquiries, or technical support:
          </p>
          <p className="text-sm font-medium text-[#172B22]">
            {import.meta.env.VITE_CONTACT_EMAIL
              ? `Email: ${import.meta.env.VITE_CONTACT_EMAIL}`
              : 'Configure VITE_CONTACT_EMAIL in .env to publish an official support address.'}
          </p>
        </div>
      </div>
    );
  }

  if (mode === 'help' || mode === 'faq') {
    return (
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10 space-y-6">
        <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-5">
          <div className="flex items-center gap-3">
            <HelpCircle className="w-7 h-7 text-[#205B32]" />
            <h1 className="page-title text-[#172B22]">RePlate Help Centre & FAQ</h1>
          </div>
          <div className="space-y-4 text-sm text-[#172B22]">
            <div>
              <h2 className="font-bold">How do I use the Trilingual Voice Assistant?</h2>
              <p className="text-[#66736A] mt-1">Click the floating microphone button at the bottom-right corner, select English, தமிழ், or සිංහල, tap the mic to speak (or type directly), and confirm any action before submission.</p>
            </div>
            <div>
              <h2 className="font-bold">How do I verify my organization or volunteer profile?</h2>
              <p className="text-[#66736A] mt-1">New registrations start in Pending Verification status until reviewed by a RePlate Administrator in the Admin Verification portal.</p>
            </div>
            <div>
              <h2 className="font-bold">What happens if I lose internet connectivity?</h2>
              <p className="text-[#66736A] mt-1">RePlate displays an offline warning and blocks stale food confirmations so receivers never rely on outdated availability.</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-10">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-7 sm:p-10 space-y-4">
        <h1 className="page-title text-[#205B32]">
          {mode === 'privacy' ? 'Privacy Policy' : 'Terms and Conditions'}
        </h1>
        <p className="text-sm text-[#66736A] leading-relaxed">
          {mode === 'privacy'
            ? 'RePlate collects only essential information needed to coordinate safe food donations across Sri Lanka. Exact collection and recipient addresses are restricted to authorized participants. Microphone audio is processed only on explicit push-to-talk consent and is not stored raw by default. Users may delete their account at any time from Profile settings.'
            : 'By using RePlate, donors affirm that surplus food declarations are accurate to the best of their knowledge, receivers confirm timely handling, and volunteers uphold respectful, hygienic transport. RePlate is a coordination platform and does not replace certified food safety inspections.'}
        </p>
      </div>
    </div>
  );
}

export function GlobalSearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [query, setQuery] = useState(initialQ);
  const [results, setResults] = useState<{ donations: Donation[] }>({ donations: [] });
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!query.trim()) {
      setResults({ donations: [] });
      return;
    }
    setLoading(true);
    const timer = window.setTimeout(() => {
      setSearchParams({ q: query.trim() });
      apiFetch<{ donations: Donation[] }>(`/api/analytics/search?q=${encodeURIComponent(query.trim())}`)
        .then((res) => setResults({ donations: res.donations }))
        .catch(() => undefined)
        .finally(() => setLoading(false));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [query, setSearchParams]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <h1 className="page-title text-[#172B22] flex items-center gap-2">
        <Search className="w-6 h-6 text-[#205B32]" />
        Global Search
      </h1>
      <SearchField value={query} onChange={setQuery} placeholder="Search food, cities, categories..." />
      {loading && <p className="text-sm text-[#66736A]">Searching...</p>}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {results.donations.map((d) => (
          <FoodCard key={d.id} donation={d} />
        ))}
      </div>
    </div>
  );
}
