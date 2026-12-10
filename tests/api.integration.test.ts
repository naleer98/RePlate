// @vitest-environment node
import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../server/app.js';
import { ensureSeeded } from '../server/db/seed.js';
import { computeSmartMatches } from '../server/services/matching.js';
import { computeStatisticalWasteForecast } from '../server/services/forecasting.js';
import { classifyGeminiError } from '../server/services/gemini.js';
import { DEFAULT_SYSTEM_SETTINGS } from '../shared/constants.js';
import type { Donation, UserProfile } from '../shared/types.js';

const app = createApp();

describe('RePlate Backend API & Safety Integration Tests', () => {
  let donorToken = '';
  let receiverToken = '';
  let adminToken = '';

  beforeAll(async () => {
    await ensureSeeded(true);

    const donorRes = await request(app).post('/api/auth/demo-login').send({ userId: 'usr_donor_colombo' });
    donorToken = donorRes.body.token;

    const recRes = await request(app).post('/api/auth/demo-login').send({ userId: 'usr_receiver_colombo' });
    receiverToken = recRes.body.token;

    const admRes = await request(app).post('/api/auth/demo-login').send({ userId: 'usr_admin_replate' });
    adminToken = admRes.body.token;
  });

  it('GET /api/health returns service status without leaking secrets', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.timezone).toBe('Asia/Colombo');
    expect(typeof res.body.geminiConfigured).toBe('boolean');
  });

  it('blocks self-registration as admin (RBAC security)', async () => {
    const res = await request(app).post('/api/auth/register').send({
      fullName: 'Malicious User',
      email: 'hacker@example.com',
      password: 'Password123!',
      role: 'admin',
      location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 01', lat: 6.9, lng: 79.8 },
      consentAccepted: true,
    });
    expect(res.status).toBe(403);
  });

  it('blocks unauthorized non-admin access to /api/admin/overview', async () => {
    const res = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${donorToken}`);
    expect(res.status).toBe(403);

    const okRes = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(okRes.status).toBe(200);
    expect(okRes.body.totalUsers).toBeGreaterThanOrEqual(8);
  });

  it('rejects expired, unconfirmed and too-short donations without writing them', async () => {
    const now = Date.now();
    const minWindow = DEFAULT_SYSTEM_SETTINGS.safetyRules.minRemainingMinutesForRequest;
    const submit = (collectionDeadline: string, safetyConfirmed = true) => request(app)
      .post('/api/donations')
      .set('Authorization', `Bearer ${donorToken}`)
      .send({
        foodName: 'Hidden Test Curry',
        category: 'Rice and Curry',
        description: 'Testing expired deadline validation.',
        totalQuantity: 10,
        unit: 'portions',
        portions: 10,
        estimatedWeightKg: 4,
        isVegetarian: true,
        deliveryPreference: 'pickup_only',
        availablePickupTime: 'Expired',
        location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 03', lat: 6.91, lng: 79.85 },
        safety: {
          preparationDate: '2026-12-10',
          preparationTime: '08:00',
          collectionDeadline,
          safeUseDeadline: new Date(now + 4 * 3_600_000).toISOString(),
          storageCondition: 'ambient',
          packagingCondition: 'individual_meal_packs',
          ingredients: ['Rice'],
          knownAllergens: [],
          handlingNotes: '',
          safetyConfirmed,
          disclaimerAccepted: true,
        },
      });
    const expired = await submit(new Date(now - 60_000).toISOString());
    expect(expired.status).toBe(400);
    const unconfirmed = await submit(new Date(now + 3_600_000).toISOString(), false);
    expect(unconfirmed.status).toBe(400);
    const short = await submit(new Date(now + (minWindow - 1) * 60_000).toISOString());
    expect(short.status).toBe(400);
    expect(short.body.code).toBe('COLLECTION_WINDOW_TOO_SHORT');
    expect(short.body.error).toContain(`${minWindow} minutes`);
    const ambiguous = await submit(new Date(now + 3_600_000).toISOString().slice(0, -1));
    expect(ambiguous.status).toBe(400);
    expect(ambiguous.body.error).toContain('include a time zone');
    const ownerList = await request(app).get('/api/donations?mine=true').set('Authorization', `Bearer ${donorToken}`);
    expect(ownerList.body.donations.some((item: Donation) => item.foodName === 'Hidden Test Curry')).toBe(false);
  });

  it('enforces end-to-end transactional food rescue & prevents overbooking', async () => {
    const futureCol = new Date(Date.now() + 4 * 3600 * 1000).toISOString();
    const futureSafe = new Date(Date.now() + 6 * 3600 * 1000).toISOString();

    const createRes = await request(app)
      .post('/api/donations')
      .set('Authorization', `Bearer ${donorToken}`)
      .send({
        foodName: 'Fresh Vegetable Rice Packs',
        category: 'Vegetable Meals',
        description: 'Freshly packed vegetarian rice and vegetables for community rescue.',
        totalQuantity: 10,
        unit: 'portions',
        portions: 10,
        estimatedWeightKg: 4,
        isVegetarian: true,
        deliveryPreference: 'either',
        availablePickupTime: 'Today 15:00 - 18:00',
        location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 03', exactAddress: 'Private Kitchen 42', lat: 6.91, lng: 79.85 },
        safety: {
          preparationDate: '2026-12-10',
          preparationTime: '11:00',
          collectionDeadline: new Date(Date.parse(futureCol) + 19_800_000).toISOString().replace('Z', '+05:30'),
          safeUseDeadline: futureSafe,
          storageCondition: 'hot_held',
          packagingCondition: 'individual_meal_packs',
          ingredients: ['Rice', 'Beans'],
          knownAllergens: [],
          handlingNotes: 'Packed hot',
          safetyConfirmed: true,
          disclaimerAccepted: true,
        },
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.donation).toMatchObject({
      status: 'active', remainingQuantity: 10, safety: { collectionDeadline: futureCol, safetyConfirmed: true },
    });
    const donationId = createRes.body.donation.id;

    // Public list must strip exactAddress
    const publicList = await request(app).get('/api/donations');
    expect(publicList.headers['cache-control']).toBe('no-store');
    const pubItem = publicList.body.donations.find((d: Donation) => d.id === donationId);
    expect(pubItem).toBeDefined();
    expect(pubItem.location.exactAddress).toBeUndefined();

    // Receiver requests 7 portions
    const req1 = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${receiverToken}`)
      .send({ donationId, requestedQuantity: 7, fulfillmentMethod: 'self_pickup' });
    expect(req1.status).toBe(201);

    // Donor approves 7 portions
    const app1 = await request(app)
      .post(`/api/requests/${req1.body.request.id}/approve`)
      .set('Authorization', `Bearer ${donorToken}`)
      .send({ approvedQuantity: 7 });
    expect(app1.status).toBe(200);
    expect(app1.body.donation.remainingQuantity).toBe(3);

    // Register second receiver and try requesting 5 (> remaining 3) -> must fail 409
    const rec2Reg = await request(app).post('/api/auth/register').send({
      fullName: 'Second Receiver',
      email: `rec2_${Date.now()}@example.com`,
      password: 'Password123!',
      role: 'receiver',
      location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 04', lat: 6.89, lng: 79.85 },
      consentAccepted: true,
    });
    const rec2Req = await request(app)
      .post('/api/requests')
      .set('Authorization', `Bearer ${rec2Reg.body.token}`)
      .send({ donationId, requestedQuantity: 5, fulfillmentMethod: 'self_pickup' });
    expect(rec2Req.status).toBe(409);

    // Receiver confirms receipt -> updates impact once
    const beforeImpact = await request(app).get('/api/analytics/public');
    const conf1 = await request(app)
      .post(`/api/requests/${req1.body.request.id}/confirm-receipt`)
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(conf1.status).toBe(200);
    expect(conf1.body.request.status).toBe('fulfilled');

    // Second confirm receipt attempt is blocked (prevents double counting)
    const conf2 = await request(app)
      .post(`/api/requests/${req1.body.request.id}/confirm-receipt`)
      .set('Authorization', `Bearer ${receiverToken}`);
    expect(conf2.status).toBe(409);

    const afterImpact = await request(app).get('/api/analytics/public');
    expect(afterImpact.body.stats.confirmedMealsDistributed).toBeGreaterThan(
      beforeImpact.body.stats.confirmedMealsDistributed
    );
  });

  it('smart matching enforces allergen safety rules over score', () => {
    const donation: Donation = {
      id: 'don_match_test',
      donorId: 'd1',
      donorName: 'Donor',
      foodName: 'Peanut Sauce Noodles',
      category: 'Packaged Meals',
      description: 'Noodles with peanuts',
      imageUrls: [],
      totalQuantity: 20,
      remainingQuantity: 20,
      unit: 'portions',
      portions: 20,
      estimatedWeightKg: 8,
      dietaryTags: ['vegetarian'],
      isVegetarian: true,
      deliveryPreference: 'either',
      availablePickupTime: 'Now',
      location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 03', lat: 6.91, lng: 79.85 },
      safety: {
        preparationDate: '2026-12-10',
        preparationTime: '10:00',
        collectionDeadline: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
        safeUseDeadline: new Date(Date.now() + 6 * 3600 * 1000).toISOString(),
        storageCondition: 'hot_held',
        packagingCondition: 'individual_meal_packs',
        ingredients: ['Noodles', 'Peanuts'],
        knownAllergens: ['Peanuts'],
        handlingNotes: '',
        safetyConfirmed: true,
        disclaimerAccepted: true,
      },
      status: 'active',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const allergicReceiver: UserProfile = {
      id: 'r_allergic',
      email: 'r@example.com',
      fullName: 'Allergic Receiver',
      role: 'receiver',
      preferredLanguage: 'en',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      location: { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 03', lat: 6.91, lng: 79.85 },
      allergensToAvoid: ['Peanuts'],
      capacityPortions: 30,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const matches = computeSmartMatches(donation, [allergicReceiver], 1, DEFAULT_SYSTEM_SETTINGS);
    expect(matches[0].safetyEligible).toBe(false);
    expect(matches[0].score).toBe(0);
    expect(matches[0].ineligibleReasons.some((r) => r.includes('Allergen conflict'))).toBe(true);
  });

  it('requires private handoff codes and completed volunteer delivery before receipt', async () => {
    const volunteerLogin = await request(app).post('/api/auth/demo-login').send({ userId: 'usr_volunteer_colombo' });
    expect(volunteerLogin.status).toBe(200);
    const donor = `Bearer ${donorToken}`;
    const receiver = `Bearer ${receiverToken}`;
    const volunteer = `Bearer ${volunteerLogin.body.token}`;
    const now = new Date();
    const location = { city: 'Colombo', district: 'Colombo', generalArea: 'Colombo 03', lat: 6.91, lng: 79.85 };
    const created = await request(app).post('/api/donations').set('Authorization', donor).send({
      foodName: 'Volunteer Handoff Rice', category: 'Rice and Curry', description: 'Sealed individual meals for pickup.',
      totalQuantity: 4, unit: 'portions', portions: 4, estimatedWeightKg: 2, isVegetarian: true,
      deliveryPreference: 'either', availablePickupTime: 'Today', location,
      safety: {
        preparationDate: now.toISOString().slice(0, 10), preparationTime: '09:00',
        collectionDeadline: new Date(now.getTime() + 4 * 3_600_000).toISOString(),
        safeUseDeadline: new Date(now.getTime() + 6 * 3_600_000).toISOString(),
        storageCondition: 'hot_held', packagingCondition: 'individual_meal_packs',
        ingredients: ['Rice'], knownAllergens: [], safetyConfirmed: true, disclaimerAccepted: true,
      },
    });
    expect(created.status).toBe(201);
    const requested = await request(app).post('/api/requests').set('Authorization', receiver).send({
      donationId: created.body.donation.id, requestedQuantity: 2, fulfillmentMethod: 'volunteer_delivery',
    });
    expect(requested.status).toBe(201);
    const requestPath = `/api/requests/${requested.body.request.id}`;
    const approved = await request(app).post(`${requestPath}/approve`).set('Authorization', donor).send({});
    expect(approved.status).toBe(200);
    const { id, pickupCode, deliveryCode } = approved.body.delivery;
    expect(pickupCode).toMatch(/^\d{4}$/);
    expect(deliveryCode).toBeUndefined();
    const deliveryPath = `/api/deliveries/${id}`;
    const receiverList = await request(app).get('/api/deliveries').set('Authorization', receiver);
    const receiverDelivery = receiverList.body.deliveries.find((delivery: { id: string }) => delivery.id === id);
    expect(receiverDelivery.pickupCode).toBeUndefined();
    expect(receiverDelivery.deliveryCode).toMatch(/^\d{4}$/);
    const receipt = () => request(app).post(`${requestPath}/confirm-receipt`).set('Authorization', receiver);
    expect((await receipt()).status).toBe(409);
    const accepted = await request(app).post(`${deliveryPath}/accept`).set('Authorization', volunteer);
    expect(accepted.status).toBe(200);
    expect(accepted.body.delivery.pickupCode).toBeUndefined();
    expect(accepted.body.delivery.deliveryCode).toBeUndefined();
    const update = (status: string, verificationCode?: string) => request(app)
      .post(`${deliveryPath}/status`).set('Authorization', volunteer).send({ status, verificationCode });
    expect((await update('collected')).status).toBe(400);
    expect((await update('collected', pickupCode)).status).toBe(200);
    expect((await request(app).post(`${deliveryPath}/accept`).set('Authorization', volunteer)).status).toBe(409);
    expect((await update('in_transit')).status).toBe(200);
    expect((await update('delivered', 'invalid')).status).toBe(400);
    expect((await update('delivered', receiverDelivery.deliveryCode)).status).toBe(200);
    expect((await receipt()).body.request.status).toBe('fulfilled');
  });

  it('waste prediction refuses to fabricate forecasts with insufficient history', () => {
    const insufficient = computeStatisticalWasteForecast([], false);
    expect(insufficient.sufficientData).toBe(false);
    expect(insufficient.next7DaysForecast.length).toBe(0);
  });

  it('classifies Gemini API key, quota, billing, and model errors cleanly without leaking secrets', () => {
    expect(classifyGeminiError(Object.assign(new Error('API_KEY_INVALID'), { status: 401 })).code).toBe('INVALID_API_KEY');
    expect(classifyGeminiError(Object.assign(new Error('RESOURCE_EXHAUSTED quota'), { status: 429 })).code).toBe('QUOTA_EXCEEDED');
    expect(classifyGeminiError(Object.assign(new Error('billing disabled'), { status: 403 })).code).toBe('BILLING_REQUIRED');
    expect(classifyGeminiError(Object.assign(new Error('model not found'), { status: 404 })).code).toBe('MODEL_UNAVAILABLE');
  });
});
