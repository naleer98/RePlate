import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Download, Leaf, Info } from 'lucide-react';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { ErrorState } from '@/components/ui/FeedbackStates';
import type { PublicStats } from '@shared/types';

interface AnalyticsPayload {
  stats: PublicStats;
  approvedReceivers: number;
  donationSuccessRate: number;
  deliveryCompletionRate: number;
  conversionFactors: {
    kgPerPortionDefault: number;
    co2KgPerKgFoodEstimate: number;
    waterLitresPerKgFoodEstimate: number;
    methodologyNote: string;
  };
  categoryBreakdown: Array<{ category: string; weightKg: number; meals: number }>;
  cityBreakdown: Array<{ city: string; weightKg: number; meals: number }>;
  trends: Array<{ date: string; weightKg: number; meals: number }>;
}

const CHART_COLORS = ['#205B32', '#459B43', '#F5A623', '#16803D', '#B45309', '#66736A'];

export function ImpactPage() {
  const { t } = useTranslation();
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setError(null);
    try {
      const params = new URLSearchParams();
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      const res = await apiFetch<AnalyticsPayload>(`/api/analytics/public?${params.toString()}`, {
        skipAuth: true,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load impact analytics');
    }
  };

  useEffect(() => {
    load();
  }, [fromDate, toDate]);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="page-title text-[#172B22]">
              Sustainability Impact Dashboard
            </h1>
            {data?.stats.includesDemoData && (
              <span className="rounded-full bg-[#FFF8EC] border border-[#F5A623]/50 px-3 py-1 text-xs font-semibold text-[#B45309]">
                {t('stats.demoBadge')}
              </span>
            )}
          </div>
          <p className="text-sm text-[#66736A] mt-1">
            Confirmed redistribution metrics computed from verified completion records without double-counting.
          </p>
        </div>

        <a href="/api/analytics/export.csv" download="replate-impact-report.csv">
          <Button variant="primary" size="md" leftIcon={<Download className="w-4 h-4" />}>
            {t('common.exportCsv')}
          </Button>
        </a>
      </div>

      {error && <ErrorState message={error} onRetry={load} />}

      {/* Date Filters */}
      <div className="surface-card p-4 flex flex-wrap items-end gap-4">
        <Input label="From Date" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-44" />
        <Input label="To Date" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-44" />
        {(fromDate || toDate) && (
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setFromDate('');
              setToDate('');
            }}
          >
            Reset Dates
          </Button>
        )}
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {[
              { label: t('stats.foodRescued'), value: `${data.stats.totalFoodRescuedKg} kg` },
              { label: t('stats.mealsDistributed'), value: String(data.stats.confirmedMealsDistributed) },
              { label: 'Est. CO2e Avoided (Estimate)', value: `${data.stats.estimatedCo2SavedKg} kg` },
              { label: 'Delivery Completion Rate', value: `${data.deliveryCompletionRate}%` },
            ].map((card, i) => (
              <div key={i} className="surface-card p-5">
                <p className="text-xs font-medium text-[#66736A]">{card.label}</p>
                <p className="text-2xl font-bold text-[#205B32] mt-1">{card.value}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="surface-card p-5 space-y-3">
              <h2 className="font-bold text-base text-[#172B22]">Food Rescue Trend (kg)</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E9E2" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line type="monotone" dataKey="weightKg" name="Rescued (kg)" stroke="#205B32" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="surface-card p-5 space-y-3">
              <h2 className="font-bold text-base text-[#172B22]">Food Rescue by Sri Lankan City (kg)</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.cityBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E3E9E2" />
                    <XAxis dataKey="city" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Bar dataKey="weightKg" name="Rescued (kg)" fill="#459B43" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-5 surface-card p-5 space-y-3">
              <h2 className="font-bold text-base text-[#172B22]">Category Breakdown (kg)</h2>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.categoryBreakdown}
                      dataKey="weightKg"
                      nameKey="category"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                    >
                      {data.categoryBreakdown.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-7 surface-card p-6 space-y-3 flex flex-col justify-center">
              <h2 className="font-bold text-base text-[#205B32] flex items-center gap-2">
                <Leaf className="w-5 h-5" />
                Environmental Estimation Methodology & Assumptions
              </h2>
              <p className="text-sm text-[#172B22] leading-relaxed">
                {data.conversionFactors.methodologyNote}
              </p>
              <div className="rounded-xl bg-[#FFF8EC] border border-[#E3E9E2] p-3 text-xs text-[#66736A] flex items-start gap-2">
                <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                <span>
                  Conversion assumptions: {data.conversionFactors.kgPerPortionDefault} kg/portion ·{' '}
                  {data.conversionFactors.co2KgPerKgFoodEstimate} kg CO2e/kg food estimate. Estimated savings are not independently verified carbon audits.
                </span>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
