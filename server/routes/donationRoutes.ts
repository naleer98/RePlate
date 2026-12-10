import { Router } from 'express';
import multer from 'multer';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { dbStore } from '../db/store.js';
import { optionalAuth, requireAuth, requireRole, type AuthenticatedRequest } from '../auth.js';
import { createDonationSchema, isDonationEligible, safetyReportSchema } from '../../shared/validation.js';
import { haversineDistanceKm } from '../../shared/constants.js';
import { serverConfig } from '../config.js';
import type { Donation } from '../../shared/types.js';

export const donationRouter = Router();

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, serverConfig.uploadsDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ['.jpg', '.jpeg', '.png', '.webp'].includes(ext) ? ext : '.jpg';
    cb(null, `food_${crypto.randomBytes(8).toString('hex')}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0 },
  fileFilter: (_req, file, cb) => {
    if (['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(null, false);
    }
  },
});

function sanitizeDonationForViewer(donation: Donation, viewerId?: string, viewerRole?: string, hasApprovedAccess = false): Donation {
  const canSeeExact =
    viewerRole === 'admin' ||
    viewerId === donation.donorId ||
    hasApprovedAccess;

  if (canSeeExact) return donation;

  return {
    ...donation,
    location: {
      ...donation.location,
      exactAddress: undefined,
    },
  };
}

/**
 * Automatically expires donations whose deadlines have passed so stale listings are never shown as eligible.
 */
async function syncExpiredDonations(): Promise<void> {
  const nowMs = Date.now();
  await dbStore.withLock((db) => {
    for (const d of db.donations) {
      if (['active', 'partially_allocated'].includes(d.status)) {
        const colMs = Date.parse(d.safety.collectionDeadline);
        const safeMs = Date.parse(d.safety.safeUseDeadline);
        if (Number.isNaN(colMs) || Number.isNaN(safeMs) || colMs <= nowMs || safeMs <= nowMs) {
          d.status = 'expired';
          d.updatedAt = new Date().toISOString();
        }
      }
    }
  });
}

donationRouter.post('/upload-image', requireAuth, upload.single('image'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No valid image uploaded' });
    return;
  }
  res.json({ imageUrl: `/uploads/${req.file.filename}` });
});

donationRouter.get('/', optionalAuth, async (req: AuthenticatedRequest, res) => {
  await syncExpiredDonations();
  const q = String(req.query.q || '').trim().toLowerCase();
  const city = String(req.query.city || '').trim().toLowerCase();
  const category = String(req.query.category || '').trim();
  const vegetarianOnly = req.query.vegetarianOnly === 'true';
  const deliveryType = String(req.query.delivery || '').trim();
  const minPortions = Number(req.query.minPortions || 0);
  const includeAll = req.query.includeAll === 'true' && req.user?.role === 'admin';
  const mineOnly = req.query.mine === 'true' && Boolean(req.user);
  const userLat = req.query.lat ? Number(req.query.lat) : undefined;
  const userLng = req.query.lng ? Number(req.query.lng) : undefined;
  const maxDistanceKm = req.query.maxDistanceKm ? Number(req.query.maxDistanceKm) : undefined;

  const data = await dbStore.read((db) => {
    const approvedDonationIdsForViewer = new Set(
      req.user
        ? db.donationRequests
            .filter((r) => r.receiverId === req.user!.id && r.status === 'approved')
            .map((r) => r.donationId)
        : []
    );

    const list = db.donations
      .filter((d) => {
        if (mineOnly) return d.donorId === req.user!.id;
        if (!includeAll) {
          const check = isDonationEligible(
            d,
            Date.now(),
            db.systemSettings.safetyRules.minRemainingMinutesForRequest
          );
          if (!check.eligible) return false;
        }
        if (city && city !== 'all' && d.location.city.toLowerCase() !== city) return false;
        if (category && category !== 'all' && d.category !== category) return false;
        if (vegetarianOnly && !d.isVegetarian && !d.dietaryTags.includes('vegetarian')) return false;
        if (deliveryType && deliveryType !== 'all' && d.deliveryPreference !== 'either' && d.deliveryPreference !== deliveryType) {
          return false;
        }
        if (minPortions > 0 && d.remainingQuantity < minPortions) return false;
        if (q) {
          const hay = `${d.foodName} ${d.description} ${d.category} ${d.location.city} ${d.location.generalArea} ${d.donorOrganization || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((d) => {
        const sanitized = sanitizeDonationForViewer(
          d,
          req.user?.id,
          req.user?.role,
          approvedDonationIdsForViewer.has(d.id)
        );
        const distanceKm =
          userLat !== undefined && userLng !== undefined && !Number.isNaN(userLat) && !Number.isNaN(userLng)
            ? haversineDistanceKm(userLat, userLng, d.location.lat, d.location.lng)
            : null;
        return { ...sanitized, distanceKm };
      })
      .filter((d) => {
        if (maxDistanceKm && d.distanceKm !== null) {
          return d.distanceKm <= maxDistanceKm;
        }
        return true;
      })
      .sort((a, b) => Date.parse(a.safety.collectionDeadline) - Date.parse(b.safety.collectionDeadline));

    return list;
  });

  res.set('Cache-Control', 'no-store').json({ donations: data });
});

donationRouter.get('/:id', optionalAuth, async (req: AuthenticatedRequest, res) => {
  await syncExpiredDonations();
  const id = String(req.params.id);
  const found = await dbStore.read((db) => {
    const d = db.donations.find((item) => item.id === id);
    if (!d) return null;
    const hasAccess = req.user
      ? db.donationRequests.some(
          (r) => r.donationId === d.id && r.receiverId === req.user!.id && r.status === 'approved'
        ) ||
        db.deliveries.some((del) => del.donationId === d.id && del.volunteerId === req.user!.id)
      : false;
    return sanitizeDonationForViewer(d, req.user?.id, req.user?.role, hasAccess);
  });

  if (!found) {
    res.status(404).json({ error: 'Donation not found' });
    return;
  }
  res.json({ donation: found });
});

donationRouter.post('/', requireAuth, requireRole('donor', 'admin'), async (req: AuthenticatedRequest, res) => {
  const parsed = createDonationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid donation details',
      issues: parsed.error.issues,
    });
    return;
  }

  const data = parsed.data;
  const nowMs = Date.now();
  const colMs = Date.parse(data.safety.collectionDeadline);
  const safeMs = Date.parse(data.safety.safeUseDeadline);

  if (Number.isNaN(colMs) || Number.isNaN(safeMs) || colMs <= nowMs) {
    res.status(400).json({ error: 'Collection deadline must be in the future' });
    return;
  }
  if (safeMs < colMs) {
    res.status(400).json({ error: 'Safe-use deadline cannot be earlier than the collection deadline' });
    return;
  }

  const now = new Date().toISOString();
  const donor = req.user!;
  const newDonation: Donation = {
    id: dbStore.generateId('don'),
    donorId: donor.id,
    donorName: donor.fullName,
    donorOrganization: donor.organizationName,
    foodName: data.foodName.trim(),
    category: data.category as Donation['category'],
    description: data.description.trim(),
    imageUrls: data.imageUrls.length > 0 ? data.imageUrls : ['/images/sri-lankan-rice-curry.jpg'],
    totalQuantity: data.totalQuantity,
    remainingQuantity: data.totalQuantity,
    unit: data.unit,
    portions: data.portions,
    estimatedWeightKg: data.estimatedWeightKg,
    dietaryTags: data.dietaryTags,
    isVegetarian: data.isVegetarian || data.dietaryTags.includes('vegetarian'),
    deliveryPreference: data.deliveryPreference,
    availablePickupTime: data.availablePickupTime.trim(),
    location: data.location,
    safety: {
      ...data.safety,
      collectionDeadline: new Date(colMs).toISOString(),
      safeUseDeadline: new Date(safeMs).toISOString(),
    },
    aiMetadata: data.aiMetadata,
    status: 'active',
    isDemo: donor.isDemo || false,
    createdAt: now,
    updatedAt: now,
  };

  const minimumWindow = await dbStore.withLock((db) => {
    const minRemaining = db.systemSettings.safetyRules.minRemainingMinutesForRequest;
    if (!isDonationEligible(newDonation, Date.now(), minRemaining).eligible) return minRemaining;
    db.donations.unshift(newDonation);
    // Notify nearby verified receivers in the same city
    const receiversInCity = db.users.filter(
      (u) => u.role === 'receiver' && u.verificationStatus === 'verified' && u.location.city === newDonation.location.city
    );
    for (const r of receiversInCity) {
      db.notifications.unshift({
        id: dbStore.generateId('notif'),
        userId: r.id,
        type: 'nearby_food',
        title: `New food available in ${newDonation.location.city}`,
        message: `${newDonation.foodName} (${newDonation.totalQuantity} ${newDonation.unit}) listed by ${newDonation.donorOrganization || newDonation.donorName}.`,
        relatedId: newDonation.id,
        read: false,
        createdAt: now,
      });
    }
    return null;
  });

  if (minimumWindow !== null) {
    res.status(400).json({
      code: 'COLLECTION_WINDOW_TOO_SHORT',
      error: `To publish this donation, set a collection deadline at least ${minimumWindow} minutes from now, within the food’s safe-use deadline.`,
    });
    return;
  }

  await dbStore.appendLog(donor.id, donor.role, 'CREATE_DONATION', 'donation', newDonation.id, `Listed ${newDonation.foodName}`);
  res.status(201).json({ donation: newDonation });
});

donationRouter.patch('/:id', requireAuth, requireRole('donor', 'admin'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    foodName: z.string().min(2).max(140).optional(),
    description: z.string().min(8).max(1200).optional(),
    availablePickupTime: z.string().min(3).max(100).optional(),
    totalQuantity: z.number().positive().optional(),
    status: z.enum(['withdrawn', 'cancelled']).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid update data' });
    return;
  }

  const outcome = await dbStore.withLock((db) => {
    const idx = db.donations.findIndex((d) => d.id === id);
    if (idx === -1) return { status: 404, error: 'Donation not found' } as const;
    const d = db.donations[idx];
    if (req.user!.role !== 'admin' && d.donorId !== req.user!.id) {
      return { status: 403, error: 'Forbidden' } as const;
    }

    const allocatedQty = d.totalQuantity - d.remainingQuantity;
    if (parsed.data.totalQuantity !== undefined && parsed.data.totalQuantity < allocatedQty) {
      return {
        status: 409,
        error: `Cannot reduce quantity below already allocated amount (${allocatedQty} ${d.unit})`,
      } as const;
    }

    if (parsed.data.totalQuantity !== undefined) {
      const diff = parsed.data.totalQuantity - d.totalQuantity;
      d.totalQuantity = parsed.data.totalQuantity;
      d.remainingQuantity = Math.max(0, d.remainingQuantity + diff);
    }

    if (parsed.data.foodName) d.foodName = parsed.data.foodName;
    if (parsed.data.description) d.description = parsed.data.description;
    if (parsed.data.availablePickupTime) d.availablePickupTime = parsed.data.availablePickupTime;
    if (parsed.data.status) d.status = parsed.data.status;
    d.updatedAt = new Date().toISOString();

    return { status: 200, donation: d } as const;
  });

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({ donation: outcome.donation });
});

donationRouter.post('/:id/report-safety', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const parsed = safetyReportSchema.safeParse({ ...req.body, donationId: id });
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid safety report' });
    return;
  }

  const report = await dbStore.withLock((db) => {
    const now = new Date().toISOString();
    const item = {
      id: dbStore.generateId('rep'),
      donationId: id,
      deliveryId: parsed.data.deliveryId,
      reporterId: req.user!.id,
      reporterName: req.user!.fullName,
      severity: parsed.data.severity,
      category: parsed.data.category,
      description: parsed.data.description,
      status: 'open' as const,
      createdAt: now,
      updatedAt: now,
    };
    db.safetyReports.unshift(item);

    if (parsed.data.severity === 'critical' || parsed.data.severity === 'high') {
      const don = db.donations.find((d) => d.id === id);
      if (don && ['active', 'partially_allocated'].includes(don.status)) {
        don.status = 'flagged';
        don.updatedAt = now;
      }
    }

    for (const admin of db.users.filter((u) => u.role === 'admin')) {
      db.notifications.unshift({
        id: dbStore.generateId('notif'),
        userId: admin.id,
        type: 'safety_report',
        title: `Food safety report (${parsed.data.severity})`,
        message: `${req.user!.fullName} reported ${parsed.data.category.replace(/_/g, ' ')} on donation ${id}.`,
        relatedId: item.id,
        read: false,
        createdAt: now,
      });
    }
    return item;
  });

  res.status(201).json({ report });
});
