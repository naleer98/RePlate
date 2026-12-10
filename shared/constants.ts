import type { FoodCategory, PackagingCondition, StorageCondition, SystemSettings } from './types.js';

export const APP_TIMEZONE = 'Asia/Colombo';

export const BRAND_COLORS = {
  primaryGreen: '#205B32',
  secondaryGreen: '#459B43',
  accentOrange: '#F5A623',
  creamBg: '#FFF8EC',
  whiteSurface: '#FFFFFF',
  primaryText: '#172B22',
  secondaryText: '#66736A',
  border: '#E3E9E2',
  lightGreenBg: '#EAF4E5',
  success: '#16803D',
  warning: '#B45309',
  error: '#DC2626',
} as const;

export interface SriLankaCity {
  city: string;
  district: string;
  lat: number;
  lng: number;
  nameTa: string;
  nameSi: string;
}

export const SRI_LANKA_CITIES: SriLankaCity[] = [
  { city: 'Colombo', district: 'Colombo', lat: 6.9271, lng: 79.8612, nameTa: 'கொழும்பு', nameSi: 'කොළඹ' },
  { city: 'Kandy', district: 'Kandy', lat: 7.2906, lng: 80.6337, nameTa: 'கண்டி', nameSi: 'මහනුවර' },
  { city: 'Galle', district: 'Galle', lat: 6.0535, lng: 80.221, nameTa: 'காலி', nameSi: 'ගාල්ල' },
  { city: 'Jaffna', district: 'Jaffna', lat: 9.6615, lng: 80.0255, nameTa: 'யாழ்ப்பாணம்', nameSi: 'යාපනය' },
  { city: 'Batticaloa', district: 'Batticaloa', lat: 7.731, lng: 81.6747, nameTa: 'மட்டக்களப்பு', nameSi: 'මඩකලපුව' },
  { city: 'Kurunegala', district: 'Kurunegala', lat: 7.4863, lng: 80.3647, nameTa: 'குருநாகல்', nameSi: 'කුරුණෑගල' },
  { city: 'Trincomalee', district: 'Trincomalee', lat: 8.5874, lng: 81.2152, nameTa: 'திருகோணமலை', nameSi: 'ත්‍රිකුණාමලය' },
];

export const FOOD_CATEGORIES: FoodCategory[] = [
  'Rice and Curry',
  'Bread',
  'String Hoppers',
  'Hoppers',
  'Vegetable Meals',
  'Biryani',
  'Fruits',
  'Bakery Products',
  'Packaged Meals',
];

export const STORAGE_CONDITIONS: StorageCondition[] = [
  'hot_held',
  'refrigerated',
  'ambient',
  'frozen',
];

export const PACKAGING_CONDITIONS: PackagingCondition[] = [
  'individual_meal_packs',
  'sealed_food_grade',
  'covered_containers',
  'crates',
];

export const COMMON_ALLERGENS = [
  'Peanuts',
  'Tree Nuts',
  'Milk / Dairy',
  'Eggs',
  'Wheat / Gluten',
  'Soy',
  'Fish',
  'Shellfish / Prawns',
  'Sesame',
  'Coconut',
];

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  matchingWeights: {
    deadlineUrgency: 0.3,
    demandCompatibility: 0.25,
    distanceFeasibility: 0.25,
    dietaryMatch: 0.1,
    logisticsAvailability: 0.1,
  },
  safetyRules: {
    minRemainingMinutesForRequest: 20,
    minRemainingMinutesForVolunteerDelivery: 45,
    requireAllergenDeclaration: true,
    requirePreparationTimestamp: true,
  },
  conversionFactors: {
    kgPerPortionDefault: 0.38,
    co2KgPerKgFoodEstimate: 2.5,
    waterLitresPerKgFoodEstimate: 850,
    methodologyNote:
      'Environmental savings are estimates calculated from confirmed completed redistribution weights using standard UNEP/FAO food-waste conversion approximations (2.5 kg CO2e/kg and ~850 L water/kg). They are not independently verified lifecycle audits.',
  },
  demoModeEnabled: true,
};

export function haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 10) / 10;
}
