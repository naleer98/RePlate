import { haversineDistanceKm } from '../../shared/constants.js';
import { isDonationEligible } from '../../shared/validation.js';
import type {
  Donation,
  SmartMatchRecommendation,
  SystemSettings,
  UserProfile,
} from '../../shared/types.js';

export function computeSmartMatches(
  donation: Donation,
  receivers: UserProfile[],
  availableVolunteersCount: number,
  settings: SystemSettings
): SmartMatchRecommendation[] {
  const eligibility = isDonationEligible(
    donation,
    Date.now(),
    settings.safetyRules.minRemainingMinutesForRequest
  );

  const nowMs = Date.now();
  const deadlineMs = Date.parse(donation.safety.collectionDeadline);
  const hoursRemaining = Math.max(0, (deadlineMs - nowMs) / (3600 * 1000));
  const deadlineUrgencyScore = hoursRemaining <= 2 ? 100 : hoursRemaining <= 6 ? 85 : hoursRemaining <= 12 ? 65 : 45;

  const weights = settings.matchingWeights;
  const results: SmartMatchRecommendation[] = [];

  for (const receiver of receivers) {
    if (receiver.role !== 'receiver' || receiver.verificationStatus === 'suspended') continue;

    const ineligibleReasons: string[] = [];
    if (!eligibility.eligible) {
      ineligibleReasons.push(eligibility.reason || 'Donation is not eligible');
    }

    // Mandatory safety check: allergen conflict
    const avoidAllergens = (receiver.allergensToAvoid || []).map((a) => a.toLowerCase());
    const donationAllergens = (donation.safety.knownAllergens || []).map((a) => a.toLowerCase());
    const matchedConflicts = avoidAllergens.filter((a) =>
      donationAllergens.some((da) => da.includes(a) || a.includes(da))
    );
    if (matchedConflicts.length > 0) {
      ineligibleReasons.push(`Allergen conflict: ${matchedConflicts.join(', ')}`);
    }

    // Mandatory dietary restriction check
    const prefs = receiver.dietaryPreferences || [];
    if (prefs.includes('vegetarian') && !donation.isVegetarian && !donation.dietaryTags.includes('vegetarian')) {
      ineligibleReasons.push('Receiver requires vegetarian food');
    }
    if (prefs.includes('vegan') && !donation.dietaryTags.includes('vegan')) {
      ineligibleReasons.push('Receiver requires vegan food');
    }

    const receiverCapacity = receiver.capacityPortions || 25;
    const requiredQuantity = Math.min(donation.remainingQuantity, receiverCapacity);
    const demandRatio =
      donation.remainingQuantity > 0
        ? Math.min(1, receiverCapacity / donation.remainingQuantity)
        : 0;
    const demandCompatibility = Math.round(demandRatio * 100);

    const distanceKm = haversineDistanceKm(
      donation.location.lat,
      donation.location.lng,
      receiver.location.lat,
      receiver.location.lng
    );

    // Sri Lanka urban/intercity rough road estimate (only used as transparent heuristic if Maps API is absent)
    const estimatedTravelMinutes = Math.max(8, Math.round((distanceKm / 28) * 60));
    const distanceFeasibility =
      distanceKm <= 5 ? 100 : distanceKm <= 15 ? 85 : distanceKm <= 40 ? 60 : distanceKm <= 100 ? 35 : 15;

    // Prevent delivery matches when deadline cannot be met
    if (
      donation.deliveryPreference === 'volunteer_delivery' &&
      hoursRemaining * 60 < estimatedTravelMinutes + settings.safetyRules.minRemainingMinutesForVolunteerDelivery
    ) {
      ineligibleReasons.push('Insufficient time before collection deadline for delivery');
    }

    const dietaryMatch =
      prefs.length === 0
        ? 85
        : prefs.every((p) => donation.dietaryTags.includes(p))
          ? 100
          : 60;

    const logisticsAvailability =
      donation.deliveryPreference === 'pickup_only'
        ? 85
        : availableVolunteersCount > 0
          ? 95
          : 40;

    const safetyEligible = ineligibleReasons.length === 0 && receiver.verificationStatus === 'verified';
    if (receiver.verificationStatus !== 'verified') {
      ineligibleReasons.push(`Receiver verification status is ${receiver.verificationStatus}`);
    }

    const weightedScore = Math.round(
      deadlineUrgencyScore * weights.deadlineUrgency +
        demandCompatibility * weights.demandCompatibility +
        distanceFeasibility * weights.distanceFeasibility +
        dietaryMatch * weights.dietaryMatch +
        logisticsAvailability * weights.logisticsAvailability
    );

    results.push({
      receiverId: receiver.id,
      receiverName: receiver.fullName,
      organizationName: receiver.organizationName,
      generalLocation: receiver.location.generalArea || receiver.location.city,
      distanceKm,
      estimatedTravelMinutes,
      requiredQuantity,
      score: safetyEligible ? weightedScore : 0,
      breakdown: {
        deadlineUrgency: deadlineUrgencyScore,
        demandCompatibility,
        distanceFeasibility,
        dietaryMatch,
        logisticsAvailability,
      },
      safetyEligible,
      ineligibleReasons,
      explanation: safetyEligible
        ? `Compatible quantity (${requiredQuantity} ${donation.unit}), ~${distanceKm} km away in ${receiver.location.city}, and passes all allergen & dietary checks.`
        : `Excluded by safety/eligibility rules: ${ineligibleReasons.join('; ')}`,
      aiGeneratedExplanation: false,
    });
  }

  return results.sort((a, b) => {
    if (a.safetyEligible !== b.safetyEligible) return a.safetyEligible ? -1 : 1;
    return b.score - a.score;
  });
}
