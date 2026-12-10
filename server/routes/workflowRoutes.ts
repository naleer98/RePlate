import { Router } from 'express';
import { randomInt } from 'node:crypto';
import { z } from 'zod';
import { dbStore } from '../db/store.js';
import { requireAuth, requireRole, type AuthenticatedRequest } from '../auth.js';
import { createRequestSchema, isDonationEligible } from '../../shared/validation.js';
import type { Delivery, DeliveryStatus, DeliveryView, DonationRequest } from '../../shared/types.js';

export const workflowRouter = Router();

function deliveryForUser(delivery: Delivery, user: NonNullable<AuthenticatedRequest['user']>): DeliveryView {
  const { pickupCode, deliveryCode, ...view } = delivery;
  if (user.role === 'admin') return delivery;
  if (delivery.donorId === user.id) return { ...view, pickupCode };
  if (delivery.receiverId === user.id) return { ...view, deliveryCode };
  return view;
}

const VALID_DELIVERY_TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
  assigned: ['accepted', 'cancelled', 'issue_reported'],
  accepted: ['travelling_to_pickup', 'collected', 'cancelled', 'issue_reported'],
  travelling_to_pickup: ['collected', 'cancelled', 'issue_reported'],
  collected: ['in_transit', 'delivered', 'issue_reported'],
  in_transit: ['delivered', 'issue_reported'],
  delivered: ['receipt_confirmed', 'issue_reported'],
  receipt_confirmed: [],
  cancelled: ['assigned'],
  issue_reported: ['assigned', 'cancelled', 'delivered'],
};

// -------------------- REQUESTS --------------------

workflowRouter.get('/requests', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const requests = await dbStore.read((db) => {
    if (user.role === 'admin') return db.donationRequests;
    if (user.role === 'donor') return db.donationRequests.filter((r) => r.donorId === user.id);
    if (user.role === 'receiver') return db.donationRequests.filter((r) => r.receiverId === user.id);
    return [];
  });
  res.json({ requests });
});

workflowRouter.post('/requests', requireAuth, requireRole('receiver', 'admin'), async (req: AuthenticatedRequest, res) => {
  const parsed = createRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid request payload' });
    return;
  }
  const { donationId, requestedQuantity, fulfillmentMethod, notes, dietaryNotes } = parsed.data;
  const receiver = req.user!;

  const outcome = await dbStore.withLock((db) => {
    const donation = db.donations.find((d) => d.id === donationId);
    if (!donation) return { status: 404, error: 'Donation not found' } as const;

    const minMins =
      fulfillmentMethod === 'volunteer_delivery'
        ? db.systemSettings.safetyRules.minRemainingMinutesForVolunteerDelivery
        : db.systemSettings.safetyRules.minRemainingMinutesForRequest;

    const eligibility = isDonationEligible(donation, Date.now(), minMins);
    if (!eligibility.eligible) {
      return { status: 400, error: eligibility.reason || 'Donation is not eligible' } as const;
    }

    if (requestedQuantity > donation.remainingQuantity) {
      return {
        status: 409,
        error: `Requested quantity (${requestedQuantity}) exceeds available remaining quantity (${donation.remainingQuantity} ${donation.unit})`,
      } as const;
    }

    const duplicate = db.donationRequests.find(
      (r) =>
        r.donationId === donationId &&
        r.receiverId === receiver.id &&
        ['pending', 'approved'].includes(r.status)
    );
    if (duplicate) {
      return { status: 409, error: 'You already have an active request for this donation' } as const;
    }

    const now = new Date().toISOString();
    const request: DonationRequest = {
      id: dbStore.generateId('req'),
      donationId: donation.id,
      donationFoodName: donation.foodName,
      donorId: donation.donorId,
      receiverId: receiver.id,
      receiverName: receiver.fullName,
      receiverOrganization: receiver.organizationName,
      receiverLocation: receiver.location,
      requestedQuantity,
      approvedQuantity: 0,
      unit: donation.unit,
      fulfillmentMethod,
      notes,
      dietaryNotes,
      status: 'pending',
      isDemo: receiver.isDemo || donation.isDemo,
      createdAt: now,
      updatedAt: now,
    };

    db.donationRequests.unshift(request);
    db.notifications.unshift({
      id: dbStore.generateId('notif'),
      userId: donation.donorId,
      type: 'request_received',
      title: 'New food request received',
      message: `${receiver.organizationName || receiver.fullName} requested ${requestedQuantity} ${donation.unit} of ${donation.foodName}.`,
      relatedId: request.id,
      read: false,
      createdAt: now,
    });

    return { status: 201, request } as const;
  });

  if (outcome.status !== 201) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  await dbStore.appendLog(receiver.id, receiver.role, 'CREATE_REQUEST', 'request', outcome.request.id, `Requested ${requestedQuantity} from ${donationId}`);
  res.status(201).json({ request: outcome.request });
});

workflowRouter.post('/requests/:id/approve', requireAuth, requireRole('donor', 'admin'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    approvedQuantity: z.number().positive().optional(),
    collectionInstructions: z.string().max(400).optional(),
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid approval payload' });
    return;
  }

  // Transactional allocation inside dbStore.withLock prevents concurrent overbooking
  const outcome = await dbStore.withLock((db) => {
    const reqItem = db.donationRequests.find((r) => r.id === id);
    if (!reqItem) return { status: 404, error: 'Request not found' } as const;
    if (req.user!.role !== 'admin' && reqItem.donorId !== req.user!.id) {
      return { status: 403, error: 'Only the donor can approve this request' } as const;
    }
    if (reqItem.status !== 'pending') {
      return { status: 409, error: `Request is already ${reqItem.status}` } as const;
    }

    const donation = db.donations.find((d) => d.id === reqItem.donationId);
    if (!donation) return { status: 404, error: 'Parent donation not found' } as const;

    const eligibility = isDonationEligible(donation, Date.now(), 1);
    if (!eligibility.eligible) {
      return { status: 409, error: eligibility.reason || 'Donation is no longer eligible' } as const;
    }

    const qtyToApprove = parsed.data.approvedQuantity ?? reqItem.requestedQuantity;
    if (qtyToApprove > donation.remainingQuantity) {
      return {
        status: 409,
        error: `Insufficient remaining quantity: only ${donation.remainingQuantity} ${donation.unit} available`,
      } as const;
    }

    const now = new Date().toISOString();
    donation.remainingQuantity = Math.round((donation.remainingQuantity - qtyToApprove) * 100) / 100;
    donation.status = donation.remainingQuantity <= 0 ? 'fully_allocated' : 'partially_allocated';
    donation.updatedAt = now;

    reqItem.approvedQuantity = qtyToApprove;
    reqItem.status = 'approved';
    reqItem.updatedAt = now;

    let createdDelivery: Delivery | undefined;
    if (reqItem.fulfillmentMethod === 'volunteer_delivery') {
      const volunteer = db.users.find(
        (u) =>
          u.role === 'volunteer' &&
          u.verificationStatus === 'verified' &&
          u.volunteerAvailable !== false &&
          u.location.city === donation.location.city
      );

      createdDelivery = {
        id: dbStore.generateId('del'),
        requestId: reqItem.id,
        donationId: donation.id,
        foodName: donation.foodName,
        quantity: qtyToApprove,
        unit: donation.unit,
        donorId: donation.donorId,
        donorName: donation.donorOrganization || donation.donorName,
        receiverId: reqItem.receiverId,
        receiverName: reqItem.receiverOrganization || reqItem.receiverName,
        volunteerId: volunteer?.id,
        volunteerName: volunteer?.fullName,
        pickupLocation: donation.location,
        dropoffLocation: reqItem.receiverLocation,
        collectionInstructions: parsed.data.collectionInstructions || donation.safety.handlingNotes,
        deliveryInstructions: reqItem.notes,
        pickupCode: String(randomInt(1000, 10000)),
        deliveryCode: String(randomInt(1000, 10000)),
        status: 'assigned',
        statusHistory: [
          {
            status: 'assigned',
            timestamp: now,
            actorId: req.user!.id,
            note: volunteer ? `Matched to ${volunteer.fullName}` : 'Open for available volunteers',
          },
        ],
        isDemo: donation.isDemo,
        createdAt: now,
        updatedAt: now,
      };
      db.deliveries.unshift(createdDelivery);

      if (volunteer) {
        db.notifications.unshift({
          id: dbStore.generateId('notif'),
          userId: volunteer.id,
          type: 'delivery_assigned',
          title: 'New delivery opportunity assigned',
          message: `Pickup ${qtyToApprove} ${donation.unit} of ${donation.foodName} in ${donation.location.city}.`,
          relatedId: createdDelivery.id,
          read: false,
          createdAt: now,
        });
      }
    }

    db.notifications.unshift({
      id: dbStore.generateId('notif'),
      userId: reqItem.receiverId,
      type: 'request_approved',
      title: 'Food request approved!',
      message: `${qtyToApprove} ${donation.unit} of ${donation.foodName} reserved for you.`,
      relatedId: reqItem.id,
      read: false,
      createdAt: now,
    });

    return { status: 200, request: reqItem, donation, delivery: createdDelivery } as const;
  });

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  await dbStore.appendLog(req.user!.id, req.user!.role, 'APPROVE_REQUEST', 'request', id, `Approved ${outcome.request.approvedQuantity}`);
  res.json({ request: outcome.request, donation: outcome.donation, delivery: outcome.delivery && deliveryForUser(outcome.delivery, req.user!) });
});

workflowRouter.post('/requests/:id/reject', requireAuth, requireRole('donor', 'admin'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const reason = String(req.body?.reason || 'Declined by donor');

  const outcome = await dbStore.withLock((db) => {
    const reqItem = db.donationRequests.find((r) => r.id === id);
    if (!reqItem) return { status: 404, error: 'Request not found' } as const;
    if (req.user!.role !== 'admin' && reqItem.donorId !== req.user!.id) {
      return { status: 403, error: 'Forbidden' } as const;
    }
    if (reqItem.status !== 'pending') {
      return { status: 409, error: `Cannot reject request in ${reqItem.status} status` } as const;
    }
    const now = new Date().toISOString();
    reqItem.status = 'rejected';
    reqItem.rejectionReason = reason;
    reqItem.updatedAt = now;
    db.notifications.unshift({
      id: dbStore.generateId('notif'),
      userId: reqItem.receiverId,
      type: 'request_rejected',
      title: 'Food request declined',
      message: `Your request for ${reqItem.donationFoodName} was declined: ${reason}`,
      relatedId: reqItem.id,
      read: false,
      createdAt: now,
    });
    return { status: 200, request: reqItem } as const;
  });

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({ request: outcome.request });
});

workflowRouter.post('/requests/:id/cancel', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);

  const outcome = await dbStore.withLock((db) => {
    const reqItem = db.donationRequests.find((r) => r.id === id);
    if (!reqItem) return { status: 404, error: 'Request not found' } as const;
    if (req.user!.role !== 'admin' && reqItem.receiverId !== req.user!.id) {
      return { status: 403, error: 'Only the requesting receiver can cancel' } as const;
    }
    if (!['pending', 'approved'].includes(reqItem.status)) {
      return { status: 409, error: `Cannot cancel request in ${reqItem.status} status` } as const;
    }

    const now = new Date().toISOString();
    if (reqItem.status === 'approved' && reqItem.approvedQuantity > 0) {
      const donation = db.donations.find((d) => d.id === reqItem.donationId);
      if (donation) {
        donation.remainingQuantity = Math.min(
          donation.totalQuantity,
          donation.remainingQuantity + reqItem.approvedQuantity
        );
        if (['fully_allocated', 'partially_allocated'].includes(donation.status)) {
          donation.status = donation.remainingQuantity === donation.totalQuantity ? 'active' : 'partially_allocated';
        }
        donation.updatedAt = now;
      }
      const del = db.deliveries.find((d) => d.requestId === reqItem.id);
      if (del && !['collected', 'in_transit', 'delivered', 'receipt_confirmed'].includes(del.status)) {
        del.status = 'cancelled';
        del.updatedAt = now;
      }
    }

    reqItem.status = 'cancelled';
    reqItem.updatedAt = now;
    return { status: 200, request: reqItem } as const;
  });

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({ request: outcome.request });
});

workflowRouter.post('/requests/:id/confirm-receipt', requireAuth, requireRole('receiver', 'admin'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);

  const outcome = await dbStore.withLock((db) => {
    const reqItem = db.donationRequests.find((r) => r.id === id);
    if (!reqItem) return { status: 404, error: 'Request not found' } as const;
    if (req.user!.role !== 'admin' && reqItem.receiverId !== req.user!.id) {
      return { status: 403, error: 'Forbidden' } as const;
    }
    if (reqItem.status !== 'approved') {
      return { status: 409, error: `Request must be approved before confirming receipt (currently ${reqItem.status})` } as const;
    }

    const del = db.deliveries.find((d) => d.requestId === reqItem.id);
    if (reqItem.fulfillmentMethod === 'volunteer_delivery' && !['delivered', 'receipt_confirmed'].includes(del?.status || '')) {
      return { status: 409, error: 'Volunteer delivery must be completed before confirming receipt' } as const;
    }

    const now = new Date().toISOString();
    reqItem.status = 'fulfilled';
    reqItem.updatedAt = now;
    if (del && del.status !== 'receipt_confirmed') {
      del.status = 'receipt_confirmed';
      del.statusHistory.push({
        status: 'receipt_confirmed',
        timestamp: now,
        actorId: req.user!.id,
        note: 'Receipt confirmed by receiver',
      });
      del.updatedAt = now;
    }

    const donation = db.donations.find((d) => d.id === reqItem.donationId);
    if (donation) {
      const pendingOrApprovedForDonation = db.donationRequests.some(
        (r) => r.donationId === donation.id && r.id !== reqItem.id && ['pending', 'approved'].includes(r.status)
      );
      if (donation.remainingQuantity <= 0 && !pendingOrApprovedForDonation) {
        donation.status = 'completed';
        donation.updatedAt = now;
      }

      // Prevent double-counting: only insert ImpactRecord if requestId not already recorded
      const alreadyCounted = db.impactRecords.some((imp) => imp.requestId === reqItem.id);
      if (!alreadyCounted) {
        const portionRatio = reqItem.approvedQuantity / Math.max(1, donation.totalQuantity);
        const weightKg = Math.round(donation.estimatedWeightKg * portionRatio * 10) / 10;
        const portionsDelivered = Math.max(1, Math.round(donation.portions * portionRatio));
        const co2Factor = db.systemSettings.conversionFactors.co2KgPerKgFoodEstimate;

        db.impactRecords.unshift({
          id: dbStore.generateId('imp'),
          donationId: donation.id,
          requestId: reqItem.id,
          deliveryId: del?.id,
          donorId: donation.donorId,
          receiverId: reqItem.receiverId,
          volunteerId: del?.volunteerId,
          category: donation.category,
          city: donation.location.city,
          portionsDelivered,
          weightKg,
          estimatedCo2SavedKg: Math.round(weightKg * co2Factor * 10) / 10,
          isDemo: donation.isDemo || reqItem.isDemo,
          confirmedAt: now,
        });
      }

      db.notifications.unshift({
        id: dbStore.generateId('notif'),
        userId: donation.donorId,
        type: 'receipt_confirmed',
        title: 'Food receipt confirmed!',
        message: `${reqItem.receiverOrganization || reqItem.receiverName} confirmed receiving ${reqItem.approvedQuantity} ${reqItem.unit} of ${donation.foodName}.`,
        relatedId: reqItem.id,
        read: false,
        createdAt: now,
      });
    }

    return { status: 200, request: reqItem } as const;
  });

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({ request: outcome.request });
});

// -------------------- DELIVERIES --------------------

workflowRouter.get('/deliveries', requireAuth, async (req: AuthenticatedRequest, res) => {
  const user = req.user!;
  const deliveries = await dbStore.read((db) => {
    if (user.role === 'admin') return db.deliveries;
    if (user.role === 'volunteer') {
      return db.deliveries.filter(
        (d) =>
          d.volunteerId === user.id ||
          (!d.volunteerId && d.status === 'assigned')
      );
    }
    if (user.role === 'donor') return db.deliveries.filter((d) => d.donorId === user.id);
    if (user.role === 'receiver') return db.deliveries.filter((d) => d.receiverId === user.id);
    return [];
  });
  res.json({ deliveries: deliveries.map((delivery) => deliveryForUser(delivery, user)) });
});

workflowRouter.post('/deliveries/:id/accept', requireAuth, requireRole('volunteer', 'admin'), async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const outcome = await dbStore.withLock((db) => {
    const del = db.deliveries.find((d) => d.id === id);
    if (!del) return { status: 404, error: 'Delivery not found' } as const;
    if (del.volunteerId && del.volunteerId !== req.user!.id && req.user!.role !== 'admin') {
      return { status: 409, error: 'Delivery already assigned to another volunteer' } as const;
    }
    if (del.status === 'accepted' && del.volunteerId === req.user!.id) {
      return { status: 200, delivery: del } as const;
    }
    if (del.status !== 'assigned') {
      return { status: 409, error: 'Only assigned deliveries can be accepted' } as const;
    }
    const now = new Date().toISOString();
    del.volunteerId = req.user!.id;
    del.volunteerName = req.user!.fullName;
    del.status = 'accepted';
    del.statusHistory.push({ status: 'accepted', timestamp: now, actorId: req.user!.id });
    del.updatedAt = now;
    return { status: 200, delivery: del } as const;
  });
  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({ delivery: deliveryForUser(outcome.delivery, req.user!) });
});

workflowRouter.post('/deliveries/:id/status', requireAuth, async (req: AuthenticatedRequest, res) => {
  const id = String(req.params.id);
  const schema = z.object({
    status: z.enum([
      'assigned',
      'accepted',
      'travelling_to_pickup',
      'collected',
      'in_transit',
      'delivered',
      'receipt_confirmed',
      'cancelled',
      'issue_reported',
    ]),
    verificationCode: z.string().optional(),
    note: z.string().max(400).optional(),
    liveLat: z.number().optional(),
    liveLng: z.number().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid delivery status payload' });
    return;
  }

  const { status: nextStatus, verificationCode, note, liveLat, liveLng } = parsed.data;

  const outcome = await dbStore.withLock((db) => {
    const del = db.deliveries.find((d) => d.id === id);
    if (!del) return { status: 404, error: 'Delivery not found' } as const;

    const isParticipant =
      req.user!.role === 'admin' ||
      del.volunteerId === req.user!.id ||
      del.donorId === req.user!.id ||
      del.receiverId === req.user!.id;

    if (!isParticipant) return { status: 403, error: 'Not authorized for this delivery' } as const;

    if (nextStatus === 'receipt_confirmed') {
      return { status: 409, error: 'Use the food request to confirm receipt' } as const;
    }
    if (nextStatus === 'accepted') {
      return { status: 409, error: 'Use the delivery acceptance action' } as const;
    }

    const allowed = VALID_DELIVERY_TRANSITIONS[del.status] || [];
    if (!allowed.includes(nextStatus) && nextStatus !== del.status) {
      return { status: 409, error: `Invalid transition from ${del.status} to ${nextStatus}` } as const;
    }

    if (nextStatus === 'collected' || nextStatus === 'delivered') {
      if (req.user!.role !== 'admin' && del.volunteerId !== req.user!.id) {
        return { status: 403, error: 'Only the assigned volunteer or an administrator can verify this handoff' } as const;
      }
      const expectedCode = nextStatus === 'collected' ? del.pickupCode : del.deliveryCode;
      if (!expectedCode || verificationCode !== expectedCode) {
        return { status: 400, error: nextStatus === 'collected' ? 'Valid pickup verification code required' : 'Valid delivery verification code required' } as const;
      }
    }
    if (nextStatus === del.status && liveLat === undefined && liveLng === undefined) {
      return { status: 200, delivery: del } as const;
    }

    const now = new Date().toISOString();
    del.status = nextStatus;
    if (nextStatus === 'issue_reported' && note) del.issueReport = note;
    if (nextStatus === 'cancelled' && req.user!.id === del.volunteerId) {
      del.volunteerId = undefined;
      del.volunteerName = undefined;
    }
    if (liveLat !== undefined && liveLng !== undefined) {
      del.liveLocationSharing = {
        enabled: true,
        lat: liveLat,
        lng: liveLng,
        expiresAt: new Date(Date.now() + 2 * 3600 * 1000).toISOString(),
        updatedAt: now,
      };
    }
    del.statusHistory.push({ status: nextStatus, timestamp: now, note, actorId: req.user!.id });
    del.updatedAt = now;

    db.notifications.unshift({
      id: dbStore.generateId('notif'),
      userId: del.receiverId,
      type:
        nextStatus === 'collected'
          ? 'delivery_collected'
          : nextStatus === 'in_transit'
            ? 'delivery_in_transit'
            : nextStatus === 'delivered'
              ? 'delivery_completed'
              : 'system',
      title: `Delivery update: ${nextStatus.replace(/_/g, ' ')}`,
      message: `${del.foodName} delivery status updated to ${nextStatus.replace(/_/g, ' ')}.`,
      relatedId: del.id,
      read: false,
      createdAt: now,
    });

    return { status: 200, delivery: del } as const;
  });

  if (outcome.status !== 200) {
    res.status(outcome.status).json({ error: outcome.error });
    return;
  }
  res.json({ delivery: deliveryForUser(outcome.delivery, req.user!) });
});
