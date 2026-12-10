import { z } from 'zod';
import { FOOD_CATEGORIES } from './constants.js';

export const geoLocationSchema = z.object({
  city: z.string().min(2).max(80),
  district: z.string().min(2).max(80),
  generalArea: z.string().min(2).max(160),
  exactAddress: z.string().max(300).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
});

export const passwordSchema = z.string().min(8, 'Password must be at least 8 characters').max(128);

export const registrationProfileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required').max(120),
  phone: z.string().min(7).max(25).optional(),
  role: z.enum(['donor', 'receiver', 'volunteer']),
  preferredLanguage: z.enum(['en', 'ta', 'si']).default('en'),
  organizationName: z.string().max(150).optional(),
  organizationCategory: z.string().max(100).optional(),
  contactPerson: z.string().max(120).optional(),
  location: geoLocationSchema,
  consentAccepted: z.literal(true, {
    error: 'Consent and privacy acknowledgement is required',
  }),
});

export const registerSchema = registrationProfileSchema.extend({
  email: z.string().trim().max(254).email('Valid email is required'),
  password: passwordSchema,
});

export const safetyDeclarationSchema = z.object({
  preparationDate: z.string().min(8),
  preparationTime: z.string().min(4),
  safeUseDeadline: z.iso.datetime({ offset: true, error: 'Safe-use deadline must include a time zone' }),
  collectionDeadline: z.iso.datetime({ offset: true, error: 'Collection deadline must include a time zone' }),
  storageCondition: z.enum(['ambient', 'refrigerated', 'hot_held', 'frozen']),
  storageTemperature: z.string().max(40).optional(),
  packagingCondition: z.enum([
    'sealed_food_grade',
    'covered_containers',
    'individual_meal_packs',
    'crates',
  ]),
  ingredients: z.array(z.string().min(1).max(80)).max(40),
  knownAllergens: z.array(z.string().min(1).max(80)).max(25),
  handlingNotes: z.string().max(500).default(''),
  safetyConfirmed: z.literal(true, {
    error: 'Mandatory food safety declaration must be confirmed',
  }),
  disclaimerAccepted: z.literal(true, {
    error: 'Food safety disclaimer must be accepted',
  }),
});

export const createDonationSchema = z.object({
  foodName: z.string().min(2).max(140),
  category: z.enum(FOOD_CATEGORIES as [string, ...string[]]),
  description: z.string().min(8).max(1200),
  imageUrls: z.array(z.string().min(1)).max(5).default([]),
  totalQuantity: z.number().positive().max(10000),
  unit: z.enum(['portions', 'kg', 'packets', 'loaves', 'boxes']),
  portions: z.number().int().positive().max(20000),
  estimatedWeightKg: z.number().positive().max(10000),
  dietaryTags: z
    .array(
      z.enum([
        'vegetarian',
        'vegan',
        'non_vegetarian',
        'dairy_free',
        'nut_free',
        'halal_friendly',
      ])
    )
    .default([]),
  isVegetarian: z.boolean().default(false),
  deliveryPreference: z.enum(['pickup_only', 'volunteer_delivery', 'either']),
  availablePickupTime: z.string().min(3).max(100),
  location: geoLocationSchema,
  safety: safetyDeclarationSchema,
  aiMetadata: z
    .object({
      scannedWithGemini: z.boolean(),
      confidenceNote: z.string().optional(),
      modelUsed: z.string().optional(),
      donorEdited: z.boolean(),
    })
    .optional(),
});

export const createRequestSchema = z.object({
  donationId: z.string().min(3),
  requestedQuantity: z.number().positive().max(10000),
  fulfillmentMethod: z.enum(['self_pickup', 'volunteer_delivery']),
  notes: z.string().max(500).optional(),
  dietaryNotes: z.string().max(300).optional(),
});

export const safetyReportSchema = z.object({
  donationId: z.string().optional(),
  deliveryId: z.string().optional(),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  category: z.enum([
    'spoilage_concern',
    'allergen_mismatch',
    'packaging_damage',
    'late_collection',
    'abuse',
    'other',
  ]),
  description: z.string().min(10).max(1500),
});

export function isDonationEligible(
  donation: { status: string; remainingQuantity: number; safety: { collectionDeadline: string; safeUseDeadline: string; safetyConfirmed: boolean } },
  nowMs = Date.now(),
  minRemainingMinutes = 1
): { eligible: boolean; reason?: string } {
  if (!donation.safety.safetyConfirmed) {
    return { eligible: false, reason: 'Safety declaration incomplete' };
  }
  if (!['active', 'partially_allocated'].includes(donation.status)) {
    return { eligible: false, reason: `Donation status is ${donation.status}` };
  }
  if (donation.remainingQuantity <= 0) {
    return { eligible: false, reason: 'No remaining quantity available' };
  }
  const collectionMs = Date.parse(donation.safety.collectionDeadline);
  const safeUseMs = Date.parse(donation.safety.safeUseDeadline);
  if (Number.isNaN(collectionMs) || Number.isNaN(safeUseMs)) {
    return { eligible: false, reason: 'Invalid deadline timestamps' };
  }
  if (safeUseMs <= nowMs) {
    return { eligible: false, reason: 'Food safe-use deadline has passed' };
  }
  if (collectionMs <= nowMs || collectionMs - nowMs < minRemainingMinutes * 60 * 1000) {
    return { eligible: false, reason: 'Collection deadline has expired or is too close' };
  }
  return { eligible: true };
}
