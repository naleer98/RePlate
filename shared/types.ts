export type UserRole = 'donor' | 'receiver' | 'volunteer' | 'admin';
export type VerificationStatus = 'pending' | 'verified' | 'rejected' | 'suspended';
export type LanguageCode = 'en' | 'ta' | 'si';

export type FoodCategory =
  | 'Rice and Curry'
  | 'Bread'
  | 'String Hoppers'
  | 'Hoppers'
  | 'Vegetable Meals'
  | 'Biryani'
  | 'Fruits'
  | 'Bakery Products'
  | 'Packaged Meals';

export type StorageCondition = 'ambient' | 'refrigerated' | 'hot_held' | 'frozen';
export type PackagingCondition =
  | 'sealed_food_grade'
  | 'covered_containers'
  | 'individual_meal_packs'
  | 'crates';

export type DietaryTag =
  | 'vegetarian'
  | 'vegan'
  | 'non_vegetarian'
  | 'dairy_free'
  | 'nut_free'
  | 'halal_friendly';

export type DonationStatus =
  | 'active'
  | 'partially_allocated'
  | 'fully_allocated'
  | 'completed'
  | 'expired'
  | 'withdrawn'
  | 'cancelled'
  | 'flagged';

export type RequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled' | 'fulfilled';

export type DeliveryStatus =
  | 'assigned'
  | 'accepted'
  | 'travelling_to_pickup'
  | 'collected'
  | 'in_transit'
  | 'delivered'
  | 'receipt_confirmed'
  | 'cancelled'
  | 'issue_reported';

export interface GeoLocation {
  city: string;
  district: string;
  generalArea: string;
  exactAddress?: string;
  lat: number;
  lng: number;
}

export interface UserProfile {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  preferredLanguage: LanguageCode;
  verificationStatus: VerificationStatus;
  emailVerified: boolean;
  consentAccepted: boolean;
  organizationName?: string;
  organizationCategory?: string;
  contactPerson?: string;
  location: GeoLocation;
  dietaryPreferences?: DietaryTag[];
  allergensToAvoid?: string[];
  capacityPortions?: number;
  vehicleType?: 'bicycle' | 'motorcycle' | 'three_wheeler' | 'car' | 'van';
  volunteerAvailable?: boolean;
  accessibility?: {
    highContrast: boolean;
    fontScale: 'normal' | 'large' | 'xlarge';
    reducedMotion: boolean;
  };
  notificationPreferences?: {
    inApp: boolean;
    push: boolean;
    nearbyFood: boolean;
    deadlines: boolean;
  };
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SafetyDeclaration {
  preparationDate: string;
  preparationTime: string;
  safeUseDeadline: string;
  collectionDeadline: string;
  storageCondition: StorageCondition;
  storageTemperature?: string;
  packagingCondition: PackagingCondition;
  ingredients: string[];
  knownAllergens: string[];
  handlingNotes: string;
  safetyConfirmed: boolean;
  disclaimerAccepted: boolean;
}

export interface LocalizedText {
  en?: string;
  ta?: string;
  si?: string;
}

export interface Donation {
  id: string;
  donorId: string;
  donorName: string;
  donorOrganization?: string;
  foodName: string;
  category: FoodCategory;
  description: string;
  localizedDescriptions?: LocalizedText;
  imageUrls: string[];
  totalQuantity: number;
  remainingQuantity: number;
  unit: 'portions' | 'kg' | 'packets' | 'loaves' | 'boxes';
  portions: number;
  estimatedWeightKg: number;
  dietaryTags: DietaryTag[];
  isVegetarian: boolean;
  deliveryPreference: 'pickup_only' | 'volunteer_delivery' | 'either';
  availablePickupTime: string;
  location: GeoLocation;
  safety: SafetyDeclaration;
  aiMetadata?: {
    scannedWithGemini: boolean;
    confidenceNote?: string;
    modelUsed?: string;
    donorEdited: boolean;
  };
  status: DonationStatus;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface DonationRequest {
  id: string;
  donationId: string;
  donationFoodName: string;
  donorId: string;
  receiverId: string;
  receiverName: string;
  receiverOrganization?: string;
  receiverLocation: GeoLocation;
  requestedQuantity: number;
  approvedQuantity: number;
  unit: string;
  fulfillmentMethod: 'self_pickup' | 'volunteer_delivery';
  notes?: string;
  dietaryNotes?: string;
  status: RequestStatus;
  rejectionReason?: string;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Delivery {
  id: string;
  requestId: string;
  donationId: string;
  foodName: string;
  quantity: number;
  unit: string;
  donorId: string;
  donorName: string;
  receiverId: string;
  receiverName: string;
  volunteerId?: string;
  volunteerName?: string;
  pickupLocation: GeoLocation;
  dropoffLocation: GeoLocation;
  collectionInstructions?: string;
  deliveryInstructions?: string;
  pickupCode: string;
  deliveryCode: string;
  status: DeliveryStatus;
  liveLocationSharing?: {
    enabled: boolean;
    lat?: number;
    lng?: number;
    expiresAt?: string;
    updatedAt?: string;
  };
  issueReport?: string;
  statusHistory: Array<{
    status: DeliveryStatus;
    timestamp: string;
    note?: string;
    actorId: string;
  }>;
  isDemo?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type DeliveryView = Omit<Delivery, 'pickupCode' | 'deliveryCode'> &
  Partial<Pick<Delivery, 'pickupCode' | 'deliveryCode'>>;

export interface SafetyReport {
  id: string;
  donationId?: string;
  deliveryId?: string;
  reporterId: string;
  reporterName: string;
  severity: 'low' | 'medium' | 'high' | 'critical';
  category: 'spoilage_concern' | 'allergen_mismatch' | 'packaging_damage' | 'late_collection' | 'abuse' | 'other';
  description: string;
  status: 'open' | 'under_review' | 'resolved' | 'dismissed';
  adminNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppNotification {
  id: string;
  userId: string;
  type:
    | 'nearby_food'
    | 'request_received'
    | 'request_approved'
    | 'request_rejected'
    | 'deadline_approaching'
    | 'delivery_assigned'
    | 'delivery_collected'
    | 'delivery_in_transit'
    | 'delivery_completed'
    | 'receipt_confirmed'
    | 'donation_cancelled'
    | 'safety_report'
    | 'system';
  title: string;
  message: string;
  localizedTitle?: LocalizedText;
  localizedMessage?: LocalizedText;
  relatedId?: string;
  read: boolean;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actorId: string;
  actorRole: UserRole | 'system';
  action: string;
  targetType: string;
  targetId: string;
  details: string;
  createdAt: string;
}

export interface ImpactRecord {
  id: string;
  donationId: string;
  requestId: string;
  deliveryId?: string;
  donorId: string;
  receiverId: string;
  volunteerId?: string;
  category: FoodCategory;
  city: string;
  portionsDelivered: number;
  weightKg: number;
  estimatedCo2SavedKg: number;
  isDemo?: boolean;
  confirmedAt: string;
}

export interface SmartMatchRecommendation {
  receiverId: string;
  receiverName: string;
  organizationName?: string;
  generalLocation: string;
  distanceKm: number | null;
  estimatedTravelMinutes: number | null;
  requiredQuantity: number;
  score: number;
  breakdown: {
    deadlineUrgency: number;
    demandCompatibility: number;
    distanceFeasibility: number;
    dietaryMatch: number;
    logisticsAvailability: number;
  };
  safetyEligible: boolean;
  ineligibleReasons: string[];
  explanation: string;
  aiGeneratedExplanation: boolean;
}

export interface WasteForecastResult {
  sufficientData: boolean;
  dataPointsCount: number;
  minimumRequired: number;
  methodology: string;
  limitations: string;
  historicalWeeklyAvgKg: number;
  next7DaysForecast: Array<{
    day: string;
    date: string;
    predictedSurplusKg: number;
    predictedPortions: number;
    confidenceBand: string;
  }>;
  topSurplusCategories: Array<{ category: string; sharePercent: number }>;
  recommendedDonationWindow: string;
  aiExplanation?: string;
  aiRecommendations?: string[];
  aiConfigured: boolean;
}

export interface SystemSettings {
  matchingWeights: {
    deadlineUrgency: number;
    demandCompatibility: number;
    distanceFeasibility: number;
    dietaryMatch: number;
    logisticsAvailability: number;
  };
  safetyRules: {
    minRemainingMinutesForRequest: number;
    minRemainingMinutesForVolunteerDelivery: number;
    requireAllergenDeclaration: boolean;
    requirePreparationTimestamp: boolean;
  };
  conversionFactors: {
    kgPerPortionDefault: number;
    co2KgPerKgFoodEstimate: number;
    waterLitresPerKgFoodEstimate: number;
    methodologyNote: string;
  };
  demoModeEnabled: boolean;
}

export interface PublicStats {
  totalFoodRescuedKg: number;
  confirmedMealsDistributed: number;
  completedDonations: number;
  activeDonations: number;
  activeDonors: number;
  communitiesSupported: number;
  activeVolunteers: number;
  estimatedCo2SavedKg: number;
  includesDemoData: boolean;
}
