import { Router } from 'express';
import { dbStore } from '../db/store.js';
import { optionalAuth, type AuthenticatedRequest } from '../auth.js';
import { isDonationEligible } from '../../shared/validation.js';
import type { PublicStats } from '../../shared/types.js';

export const analyticsRouter = Router();

analyticsRouter.get('/public', async (req, res) => {
  const fromDate = req.query.from ? Date.parse(String(req.query.from)) : 0;
  const toDate = req.query.to ? Date.parse(String(req.query.to)) : Number.MAX_SAFE_INTEGER;

  const data = await dbStore.read((db) => {
    const filteredImpact = db.impactRecords.filter((r) => {
      const ts = Date.parse(r.confirmedAt);
      return ts >= fromDate && ts <= toDate;
    });

    const totalFoodRescuedKg = Math.round(filteredImpact.reduce((s, r) => s + r.weightKg, 0) * 10) / 10;
    const confirmedMealsDistributed = filteredImpact.reduce((s, r) => s + r.portionsDelivered, 0);
    const estimatedCo2SavedKg = Math.round(filteredImpact.reduce((s, r) => s + r.estimatedCo2SavedKg, 0) * 10) / 10;

    const completedDonations = db.donations.filter((d) => d.status === 'completed').length;
    const activeDonations = db.donations.filter((d) =>
      isDonationEligible(d, Date.now(), db.systemSettings.safetyRules.minRemainingMinutesForRequest).eligible
    ).length;

    const activeDonors = db.users.filter((u) => u.role === 'donor' && u.verificationStatus === 'verified').length;
    const approvedReceivers = db.users.filter((u) => u.role === 'receiver' && u.verificationStatus === 'verified').length;
    const activeVolunteers = db.users.filter((u) => u.role === 'volunteer' && u.verificationStatus === 'verified').length;

    const cities = new Set(filteredImpact.map((r) => r.city));

    const stats: PublicStats = {
      totalFoodRescuedKg,
      confirmedMealsDistributed,
      completedDonations,
      activeDonations,
      activeDonors,
      communitiesSupported: Math.max(approvedReceivers, cities.size),
      activeVolunteers,
      estimatedCo2SavedKg,
      includesDemoData: filteredImpact.some((r) => r.isDemo) || db.donations.some((d) => d.isDemo),
    };

    const byCategoryMap = new Map<string, { category: string; weightKg: number; meals: number }>();
    const byCityMap = new Map<string, { city: string; weightKg: number; meals: number }>();
    const byDateMap = new Map<string, { date: string; weightKg: number; meals: number }>();

    for (const r of filteredImpact) {
      const cat = byCategoryMap.get(r.category) || { category: r.category, weightKg: 0, meals: 0 };
      cat.weightKg = Math.round((cat.weightKg + r.weightKg) * 10) / 10;
      cat.meals += r.portionsDelivered;
      byCategoryMap.set(r.category, cat);

      const city = byCityMap.get(r.city) || { city: r.city, weightKg: 0, meals: 0 };
      city.weightKg = Math.round((city.weightKg + r.weightKg) * 10) / 10;
      city.meals += r.portionsDelivered;
      byCityMap.set(r.city, city);

      const day = r.confirmedAt.slice(0, 10);
      const dt = byDateMap.get(day) || { date: day, weightKg: 0, meals: 0 };
      dt.weightKg = Math.round((dt.weightKg + r.weightKg) * 10) / 10;
      dt.meals += r.portionsDelivered;
      byDateMap.set(day, dt);
    }

    const totalDonationsCount = db.donations.length || 1;
    const totalDeliveries = db.deliveries.length;
    const completedDeliveries = db.deliveries.filter((d) => ['delivered', 'receipt_confirmed'].includes(d.status)).length;

    return {
      stats,
      approvedReceivers,
      donationSuccessRate: Math.round((completedDonations / totalDonationsCount) * 100),
      deliveryCompletionRate: totalDeliveries > 0 ? Math.round((completedDeliveries / totalDeliveries) * 100) : 100,
      conversionFactors: db.systemSettings.conversionFactors,
      categoryBreakdown: Array.from(byCategoryMap.values()),
      cityBreakdown: Array.from(byCityMap.values()),
      trends: Array.from(byDateMap.values()).sort((a, b) => a.date.localeCompare(b.date)),
    };
  });

  res.json(data);
});

analyticsRouter.get('/export.csv', async (_req, res) => {
  const rows = await dbStore.read((db) => db.impactRecords);
  const header = 'ImpactID,DonationID,Category,City,PortionsDelivered,WeightKg,EstimatedCO2SavedKg,IsDemo,ConfirmedAt\n';
  const body = rows
    .map(
      (r) =>
        `${r.id},${r.donationId},"${r.category}","${r.city}",${r.portionsDelivered},${r.weightKg},${r.estimatedCo2SavedKg},${Boolean(r.isDemo)},${r.confirmedAt}`
    )
    .join('\n');

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="replate-impact-report.csv"');
  res.send(header + body);
});

analyticsRouter.get('/search', optionalAuth, async (req: AuthenticatedRequest, res) => {
  const q = String(req.query.q || '').trim().toLowerCase();
  if (!q) {
    res.json({ donations: [], requests: [], deliveries: [], notifications: [] });
    return;
  }

  const user = req.user;
  const results = await dbStore.read((db) => {
    const donations = db.donations
      .filter((d) => {
        const eligible = isDonationEligible(d).eligible || user?.role === 'admin' || d.donorId === user?.id;
        if (!eligible) return false;
        return (
          d.foodName.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q) ||
          d.location.city.toLowerCase().includes(q) ||
          d.description.toLowerCase().includes(q)
        );
      })
      .slice(0, 10)
      .map((d) => ({
        ...d,
        location: { ...d.location, exactAddress: undefined },
      }));

    const requests = user
      ? db.donationRequests
          .filter((r) => {
            const visible = user.role === 'admin' || r.donorId === user.id || r.receiverId === user.id;
            if (!visible) return false;
            return r.donationFoodName.toLowerCase().includes(q) || r.receiverName.toLowerCase().includes(q);
          })
          .slice(0, 8)
      : [];

    const deliveries = user
      ? db.deliveries
          .filter((d) => {
            const visible =
              user.role === 'admin' ||
              d.donorId === user.id ||
              d.receiverId === user.id ||
              d.volunteerId === user.id;
            if (!visible) return false;
            return d.foodName.toLowerCase().includes(q) || d.pickupLocation.city.toLowerCase().includes(q);
          })
          .slice(0, 8)
      : [];

    const notifications = user
      ? db.notifications
          .filter((n) => n.userId === user.id && (n.title.toLowerCase().includes(q) || n.message.toLowerCase().includes(q)))
          .slice(0, 8)
      : [];

    return { donations, requests, deliveries, notifications };
  });

  res.json(results);
});
