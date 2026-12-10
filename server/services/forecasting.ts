import type { Donation, WasteForecastResult } from '../../shared/types.js';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function computeStatisticalWasteForecast(
  donorDonations: Donation[],
  aiConfigured: boolean
): WasteForecastResult {
  const minimumRequired = 4;
  const count = donorDonations.length;

  if (count < minimumRequired) {
    return {
      sufficientData: false,
      dataPointsCount: count,
      minimumRequired,
      methodology:
        'Rolling day-of-week weighted mean over confirmed historical donor records (minimum 4 donations required).',
      limitations: `Insufficient historical data (${count}/${minimumRequired} records). RePlate does not fabricate forecasts without adequate donation history.`,
      historicalWeeklyAvgKg: 0,
      next7DaysForecast: [],
      topSurplusCategories: [],
      recommendedDonationWindow: 'Record at least 4 donations to identify recurring surplus windows.',
      aiConfigured,
    };
  }

  const totalWeight = donorDonations.reduce((sum, d) => sum + d.estimatedWeightKg, 0);
  const avgPerDonationKg = totalWeight / count;

  // Group by day of week
  const byDow = new Map<number, number[]>();
  const byCat = new Map<string, number>();

  for (const d of donorDonations) {
    const dt = new Date(d.createdAt);
    const dow = Number.isNaN(dt.getTime()) ? 0 : dt.getDay();
    const list = byDow.get(dow) || [];
    list.push(d.estimatedWeightKg);
    byDow.set(dow, list);

    byCat.set(d.category, (byCat.get(d.category) || 0) + d.estimatedWeightKg);
  }

  const next7DaysForecast: WasteForecastResult['next7DaysForecast'] = [];
  const today = new Date();

  for (let i = 1; i <= 7; i++) {
    const target = new Date(today.getTime() + i * 24 * 3600 * 1000);
    const dow = target.getDay();
    const dowValues = byDow.get(dow) || [];
    const predictedKg =
      dowValues.length > 0
        ? Math.round((dowValues.reduce((a, b) => a + b, 0) / dowValues.length) * 10) / 10
        : Math.round(avgPerDonationKg * 0.75 * 10) / 10;
    const predictedPortions = Math.max(1, Math.round(predictedKg / 0.38));

    next7DaysForecast.push({
      day: DAY_NAMES[dow],
      date: target.toISOString().slice(0, 10),
      predictedSurplusKg: predictedKg,
      predictedPortions,
      confidenceBand: dowValues.length >= 2 ? 'Moderate (repeated weekday data)' : 'Low (sparse weekday sample)',
    });
  }

  const topSurplusCategories = Array.from(byCat.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([category, kg]) => ({
      category,
      sharePercent: Math.round((kg / Math.max(0.1, totalWeight)) * 100),
    }));

  const historicalWeeklyAvgKg = Math.round((totalWeight / Math.max(1, count / 2)) * 10) / 10;

  return {
    sufficientData: true,
    dataPointsCount: count,
    minimumRequired,
    methodology:
      'Day-of-week empirical mean with global baseline fallback (0.38 kg/portion conversion factor).',
    limitations:
      'Estimates reflect historical RePlate listings only and do not capture unrecorded kitchen inventory, weather, or holiday spikes.',
    historicalWeeklyAvgKg,
    next7DaysForecast,
    topSurplusCategories,
    recommendedDonationWindow: '14:00 – 16:30 (post-lunch) and 20:00 – 21:30 (post-dinner)',
    aiConfigured,
  };
}
