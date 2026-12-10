import { serverConfig } from '../config.js';
import { hashPassword } from '../auth.js';
import { dbStore, type StoredUserRecord } from './store.js';
import { DEFAULT_SYSTEM_SETTINGS, SRI_LANKA_CITIES } from '../../shared/constants.js';
import type {
  Delivery,
  Donation,
  DonationRequest,
  ImpactRecord,
  SafetyReport,
} from '../../shared/types.js';

function hoursFromNow(h: number): string {
  return new Date(Date.now() + h * 3600 * 1000).toISOString();
}

function daysAgo(d: number): string {
  return new Date(Date.now() - d * 24 * 3600 * 1000).toISOString();
}

function dateStrDaysAgo(d: number): string {
  return daysAgo(d).slice(0, 10);
}

export async function ensureSeeded(force = false): Promise<void> {
  await dbStore.init();
  if (serverConfig.nodeEnv === 'production') {
    if (force) throw new Error('Demo reset is not permitted in production.');
    const hasAdmin = await dbStore.read(db => db.users.some(u => u.role === 'admin' && !u.isDemo && u.verificationStatus !== 'suspended'));
    if (!hasAdmin) {
      const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
      const password = process.env.ADMIN_PASSWORD || '';
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 12 || password.length > 128) {
        throw new Error('Set ADMIN_EMAIL and a strong ADMIN_PASSWORD (12–128 characters) for first production startup.');
      }
      const now = new Date().toISOString();
      const colombo = SRI_LANKA_CITIES[0];
      await dbStore.withLock(db => {
        if (db.users.some(u => u.email.toLowerCase() === email)) throw new Error('ADMIN_EMAIL conflicts with an existing account.');
        db.users.push({ id: dbStore.generateId('usr'), email, passwordHash: hashPassword(password), fullName: 'RePlate Administrator', role: 'admin', preferredLanguage: 'en', verificationStatus: 'verified', emailVerified: false, consentAccepted: true, isDemo: false, location: {city: colombo.city, district: colombo.district, generalArea: colombo.city, lat: colombo.lat, lng: colombo.lng}, createdAt: now, updatedAt: now });
        db.systemSettings.demoModeEnabled = false;
      });
    }
    await dbStore.withLock(db => { db.systemSettings.demoModeEnabled = false; });
    return;
  }
  const isEmpty = await dbStore.read((db) => db.users.length === 0);
  if (!isEmpty && !force) return;

  const demoPasswordHash = hashPassword('RePlateDemo@2026');
  const now = new Date().toISOString();

  const colombo = SRI_LANKA_CITIES[0];
  const kandy = SRI_LANKA_CITIES[1];
  const galle = SRI_LANKA_CITIES[2];
  const jaffna = SRI_LANKA_CITIES[3];
  const batticaloa = SRI_LANKA_CITIES[4];
  const kurunegala = SRI_LANKA_CITIES[5];
  const trinco = SRI_LANKA_CITIES[6];

  const users: StoredUserRecord[] = [
    {
      id: 'usr_donor_colombo',
      email: 'donor@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Kasun Perera',
      phone: '+94 77 000 1001',
      role: 'donor',
      preferredLanguage: 'en',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'Ceylon Spice Kitchen (Demo)',
      organizationCategory: 'Restaurant',
      contactPerson: 'Kasun Perera',
      location: {
        city: colombo.city,
        district: colombo.district,
        generalArea: 'Colombo 03 — Kollupitiya',
        exactAddress: 'No. 42 Demo Galle Road, Colombo 03',
        lat: 6.9125,
        lng: 79.8507,
      },
      isDemo: true,
      createdAt: daysAgo(30),
      updatedAt: now,
    },
    {
      id: 'usr_donor_kandy',
      email: 'bakery.kandy@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Nimali Jayawardena',
      phone: '+94 77 000 1002',
      role: 'donor',
      preferredLanguage: 'si',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'Hillside Heritage Bakery (Demo)',
      organizationCategory: 'Bakery',
      contactPerson: 'Nimali Jayawardena',
      location: {
        city: kandy.city,
        district: kandy.district,
        generalArea: 'Kandy City Centre',
        exactAddress: 'No. 18 Demo Dalada Veediya, Kandy',
        lat: 7.2936,
        lng: 80.635,
      },
      isDemo: true,
      createdAt: daysAgo(25),
      updatedAt: now,
    },
    {
      id: 'usr_donor_jaffna',
      email: 'market.jaffna@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Suresh Kumaraswamy',
      phone: '+94 77 000 1003',
      role: 'donor',
      preferredLanguage: 'ta',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'Northern Fresh Supermarket (Demo)',
      organizationCategory: 'Supermarket',
      contactPerson: 'Suresh Kumaraswamy',
      location: {
        city: jaffna.city,
        district: jaffna.district,
        generalArea: 'Jaffna Town',
        exactAddress: 'No. 105 Demo Hospital Road, Jaffna',
        lat: 9.664,
        lng: 80.019,
      },
      isDemo: true,
      createdAt: daysAgo(20),
      updatedAt: now,
    },
    {
      id: 'usr_receiver_colombo',
      email: 'receiver@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Fathima Rizwan',
      phone: '+94 77 000 2001',
      role: 'receiver',
      preferredLanguage: 'en',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'Colombo Community Care Kitchen (Demo)',
      organizationCategory: 'Charitable Organization',
      contactPerson: 'Fathima Rizwan',
      location: {
        city: colombo.city,
        district: colombo.district,
        generalArea: 'Colombo 10 — Maradana',
        exactAddress: 'No. 14 Demo Dean Road, Colombo 10',
        lat: 6.9292,
        lng: 79.8665,
      },
      dietaryPreferences: ['halal_friendly'],
      allergensToAvoid: ['Peanuts'],
      capacityPortions: 80,
      isDemo: true,
      createdAt: daysAgo(28),
      updatedAt: now,
    },
    {
      id: 'usr_receiver_galle',
      email: 'care.galle@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Chamara Silva',
      phone: '+94 77 000 2002',
      role: 'receiver',
      preferredLanguage: 'si',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'Southern Elders Home (Demo)',
      organizationCategory: 'Elderly Home',
      contactPerson: 'Chamara Silva',
      location: {
        city: galle.city,
        district: galle.district,
        generalArea: 'Galle Fort & Wakwella',
        exactAddress: 'No. 8 Demo Wakwella Road, Galle',
        lat: 6.0601,
        lng: 80.214,
      },
      dietaryPreferences: ['vegetarian'],
      allergensToAvoid: ['Shellfish / Prawns'],
      capacityPortions: 50,
      isDemo: true,
      createdAt: daysAgo(22),
      updatedAt: now,
    },
    {
      id: 'usr_receiver_jaffna',
      email: 'hope.jaffna@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Priya Selvarajah',
      phone: '+94 77 000 2003',
      role: 'receiver',
      preferredLanguage: 'ta',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'Jaffna Hope Children Centre (Demo)',
      organizationCategory: "Children's Home",
      contactPerson: 'Priya Selvarajah',
      location: {
        city: jaffna.city,
        district: jaffna.district,
        generalArea: 'Nallur, Jaffna',
        exactAddress: 'No. 22 Demo Point Pedro Road, Jaffna',
        lat: 9.674,
        lng: 80.029,
      },
      dietaryPreferences: ['vegetarian'],
      allergensToAvoid: [],
      capacityPortions: 60,
      isDemo: true,
      createdAt: daysAgo(19),
      updatedAt: now,
    },
    {
      id: 'usr_volunteer_colombo',
      email: 'volunteer@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Dilshan Fernando',
      phone: '+94 77 000 3001',
      role: 'volunteer',
      preferredLanguage: 'en',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      vehicleType: 'three_wheeler',
      volunteerAvailable: true,
      location: {
        city: colombo.city,
        district: colombo.district,
        generalArea: 'Colombo 05 — Narahenpita',
        lat: 6.892,
        lng: 79.876,
      },
      isDemo: true,
      createdAt: daysAgo(27),
      updatedAt: now,
    },
    {
      id: 'usr_volunteer_pending',
      email: 'new.volunteer@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'Arjun Ganeshan',
      phone: '+94 77 000 3002',
      role: 'volunteer',
      preferredLanguage: 'ta',
      verificationStatus: 'pending',
      emailVerified: true,
      consentAccepted: true,
      vehicleType: 'motorcycle',
      volunteerAvailable: true,
      location: {
        city: batticaloa.city,
        district: batticaloa.district,
        generalArea: 'Batticaloa Town',
        lat: 7.731,
        lng: 81.6747,
      },
      isDemo: true,
      createdAt: daysAgo(2),
      updatedAt: now,
    },
    {
      id: 'usr_admin_replate',
      email: 'admin@replate-demo.org',
      passwordHash: demoPasswordHash,
      fullName: 'RePlate Operations Admin (Demo)',
      phone: '+94 11 000 9000',
      role: 'admin',
      preferredLanguage: 'en',
      verificationStatus: 'verified',
      emailVerified: true,
      consentAccepted: true,
      organizationName: 'RePlate Governance Team',
      location: {
        city: colombo.city,
        district: colombo.district,
        generalArea: 'Colombo 01',
        lat: colombo.lat,
        lng: colombo.lng,
      },
      isDemo: true,
      createdAt: daysAgo(40),
      updatedAt: now,
    },
  ];

  const todayDate = new Date().toISOString().slice(0, 10);

  const donations: Donation[] = [
    {
      id: 'don_colombo_rice',
      donorId: 'usr_donor_colombo',
      donorName: 'Kasun Perera',
      donorOrganization: 'Ceylon Spice Kitchen (Demo)',
      foodName: 'Sri Lankan Vegetarian Rice & Curry Packs',
      category: 'Rice and Curry',
      description:
        'Freshly prepared lunch surplus: steamed Samba rice, red lentil dhal, green bean curry, jackfruit mallung, and pol sambol in sealed compostable meal boxes.',
      localizedDescriptions: {
        en: 'Freshly prepared lunch surplus: steamed Samba rice, red lentil dhal, green bean curry, jackfruit mallung, and pol sambol in sealed compostable meal boxes.',
        ta: 'புதிதாகத் தயாரிக்கப்பட்ட மதிய உணவு: சம்பா சாதம், பருப்பு கறி, பீன்ஸ் கறி, பலாக்காய் மல்லுங் மற்றும் தேங்காய் சம்பல் சீல் செய்யப்பட்ட பெட்டிகளில்.',
        si: 'අලුතින් සකසන ලද දිවා ආහාර: සම්බා බත්, පරිප්පු, බෝංචි ව්‍යංජනය, කොස් මැල්ලුම් සහ පොල් සම්බෝල සීල් කළ පෙට්ටිවල.',
      },
      imageUrls: ['/images/sri-lankan-rice-curry.jpg'],
      totalQuantity: 45,
      remainingQuantity: 30,
      unit: 'portions',
      portions: 45,
      estimatedWeightKg: 18,
      dietaryTags: ['vegetarian', 'dairy_free', 'halal_friendly'],
      isVegetarian: true,
      deliveryPreference: 'either',
      availablePickupTime: 'Today until 16:30',
      location: {
        city: colombo.city,
        district: colombo.district,
        generalArea: 'Colombo 03 — Kollupitiya',
        exactAddress: 'No. 42 Demo Galle Road, Colombo 03',
        lat: 6.9125,
        lng: 79.8507,
      },
      safety: {
        preparationDate: todayDate,
        preparationTime: '11:30',
        collectionDeadline: hoursFromNow(5),
        safeUseDeadline: hoursFromNow(7),
        storageCondition: 'hot_held',
        storageTemperature: '63°C',
        packagingCondition: 'individual_meal_packs',
        ingredients: ['Samba rice', 'Red lentils', 'Green beans', 'Young jackfruit', 'Coconut', 'Spices'],
        knownAllergens: ['Coconut'],
        handlingNotes: 'Packed immediately after lunch service using food-grade gloves.',
        safetyConfirmed: true,
        disclaimerAccepted: true,
      },
      status: 'partially_allocated',
      isDemo: true,
      createdAt: hoursFromNow(-1),
      updatedAt: now,
    },
    {
      id: 'don_kandy_bakery',
      donorId: 'usr_donor_kandy',
      donorName: 'Nimali Jayawardena',
      donorOrganization: 'Hillside Heritage Bakery (Demo)',
      foodName: 'Morning String Hoppers, Hoppers & Bread Loaves',
      category: 'String Hoppers',
      description:
        'Clean bakery tray surplus of red rice string hoppers, plain hoppers, and wholemeal bread loaves from this morning’s batch.',
      localizedDescriptions: {
        en: 'Clean bakery tray surplus of red rice string hoppers, plain hoppers, and wholemeal bread loaves from this morning’s batch.',
        ta: 'இன்று காலை தயாரிக்கப்பட்ட சிவப்பு அரிசி இடியாப்பம், ஆப்பம் மற்றும் முழு கோதுமை பாண்.',
        si: 'අද උදෑසන සැකසූ රතු කැකුළු ඉඳිආප්ප, ආප්ප සහ පාන් ගෙඩි.',
      },
      imageUrls: ['/images/sri-lankan-bakery-hoppers.jpg'],
      totalQuantity: 60,
      remainingQuantity: 60,
      unit: 'portions',
      portions: 60,
      estimatedWeightKg: 15,
      dietaryTags: ['vegetarian', 'halal_friendly'],
      isVegetarian: true,
      deliveryPreference: 'pickup_only',
      availablePickupTime: 'Today 14:00 – 19:00',
      location: {
        city: kandy.city,
        district: kandy.district,
        generalArea: 'Kandy City Centre',
        exactAddress: 'No. 18 Demo Dalada Veediya, Kandy',
        lat: 7.2936,
        lng: 80.635,
      },
      safety: {
        preparationDate: todayDate,
        preparationTime: '06:30',
        collectionDeadline: hoursFromNow(8),
        safeUseDeadline: hoursFromNow(14),
        storageCondition: 'ambient',
        packagingCondition: 'sealed_food_grade',
        ingredients: ['Red rice flour', 'Wheat flour', 'Coconut milk', 'Yeast', 'Salt'],
        knownAllergens: ['Wheat / Gluten', 'Coconut'],
        handlingNotes: 'Kept covered in ventilated bakery racks away from allergens.',
        safetyConfirmed: true,
        disclaimerAccepted: true,
      },
      status: 'active',
      isDemo: true,
      createdAt: hoursFromNow(-2),
      updatedAt: now,
    },
    {
      id: 'don_jaffna_fruits',
      donorId: 'usr_donor_jaffna',
      donorName: 'Suresh Kumaraswamy',
      donorOrganization: 'Northern Fresh Supermarket (Demo)',
      foodName: 'Sorted Tropical Fruit Crates (Banana, Mango, Papaya)',
      category: 'Fruits',
      description:
        'Ripe, unblemished Sri Lankan Kolikuttu bananas, Karthakolomban mangoes, and papayas sorted from today’s produce display.',
      imageUrls: ['/images/fresh-tropical-fruits.jpg'],
      totalQuantity: 35,
      remainingQuantity: 35,
      unit: 'kg',
      portions: 70,
      estimatedWeightKg: 35,
      dietaryTags: ['vegetarian', 'vegan', 'dairy_free', 'nut_free', 'halal_friendly'],
      isVegetarian: true,
      deliveryPreference: 'either',
      availablePickupTime: 'Today until 20:00',
      location: {
        city: jaffna.city,
        district: jaffna.district,
        generalArea: 'Jaffna Town',
        exactAddress: 'No. 105 Demo Hospital Road, Jaffna',
        lat: 9.664,
        lng: 80.019,
      },
      safety: {
        preparationDate: todayDate,
        preparationTime: '08:00',
        collectionDeadline: hoursFromNow(10),
        safeUseDeadline: hoursFromNow(36),
        storageCondition: 'ambient',
        packagingCondition: 'crates',
        ingredients: ['Kolikuttu banana', 'Karthakolomban mango', 'Papaya', 'Pineapple'],
        knownAllergens: [],
        handlingNotes: 'Whole uncut fruit in sanitized produce crates.',
        safetyConfirmed: true,
        disclaimerAccepted: true,
      },
      status: 'active',
      isDemo: true,
      createdAt: hoursFromNow(-3),
      updatedAt: now,
    },
    {
      id: 'don_colombo_biryani',
      donorId: 'usr_donor_colombo',
      donorName: 'Kasun Perera',
      donorOrganization: 'Ceylon Spice Kitchen (Demo)',
      foodName: 'Vegetable & Chickpea Biryani Meal Boxes',
      category: 'Biryani',
      description:
        'Aromatic basmati vegetable biryani with spiced chickpeas, mint chutney, and caramelized onions in sealed meal containers.',
      imageUrls: ['/images/hero-community-food.jpg'],
      totalQuantity: 25,
      remainingQuantity: 25,
      unit: 'packets',
      portions: 25,
      estimatedWeightKg: 11,
      dietaryTags: ['vegetarian', 'halal_friendly'],
      isVegetarian: true,
      deliveryPreference: 'volunteer_delivery',
      availablePickupTime: 'Today 15:00 – 18:00',
      location: {
        city: colombo.city,
        district: colombo.district,
        generalArea: 'Colombo 03 — Kollupitiya',
        exactAddress: 'No. 42 Demo Galle Road, Colombo 03',
        lat: 6.9125,
        lng: 79.8507,
      },
      safety: {
        preparationDate: todayDate,
        preparationTime: '12:00',
        collectionDeadline: hoursFromNow(4),
        safeUseDeadline: hoursFromNow(6),
        storageCondition: 'hot_held',
        storageTemperature: '65°C',
        packagingCondition: 'individual_meal_packs',
        ingredients: ['Basmati rice', 'Chickpeas', 'Carrots', 'Peas', 'Cashews', 'Spices'],
        knownAllergens: ['Tree Nuts'],
        handlingNotes: 'Contains cashew garnish; packed separately in sealed packs.',
        safetyConfirmed: true,
        disclaimerAccepted: true,
      },
      status: 'active',
      isDemo: true,
      createdAt: hoursFromNow(-0.5),
      updatedAt: now,
    },
    // Historical completed donations for authentic forecasting & analytics
    ...[1, 3, 5, 7, 8, 10, 14, 15, 21].map((d, idx) => ({
      id: `don_hist_${d}`,
      donorId: idx % 2 === 0 ? 'usr_donor_colombo' : 'usr_donor_kandy',
      donorName: idx % 2 === 0 ? 'Kasun Perera' : 'Nimali Jayawardena',
      donorOrganization:
        idx % 2 === 0 ? 'Ceylon Spice Kitchen (Demo)' : 'Hillside Heritage Bakery (Demo)',
      foodName: idx % 2 === 0 ? 'Evening Rice & Curry Packs' : 'Surplus Bakery Loaves & Buns',
      category: (idx % 2 === 0 ? 'Rice and Curry' : 'Bakery Products') as Donation['category'],
      description: 'Historical completed demo donation for forecasting and impact analytics.',
      imageUrls: [
        idx % 2 === 0 ? '/images/sri-lankan-rice-curry.jpg' : '/images/sri-lankan-bakery-hoppers.jpg',
      ],
      totalQuantity: 30 + idx * 4,
      remainingQuantity: 0,
      unit: 'portions' as const,
      portions: 30 + idx * 4,
      estimatedWeightKg: Math.round((30 + idx * 4) * 0.4),
      dietaryTags: ['vegetarian' as const],
      isVegetarian: true,
      deliveryPreference: 'either' as const,
      availablePickupTime: 'Completed',
      location: idx % 2 === 0
        ? { city: colombo.city, district: colombo.district, generalArea: 'Colombo 03', lat: colombo.lat, lng: colombo.lng }
        : { city: kandy.city, district: kandy.district, generalArea: 'Kandy City', lat: kandy.lat, lng: kandy.lng },
      safety: {
        preparationDate: dateStrDaysAgo(d),
        preparationTime: '11:00',
        collectionDeadline: daysAgo(d),
        safeUseDeadline: daysAgo(d),
        storageCondition: 'hot_held' as const,
        packagingCondition: 'individual_meal_packs' as const,
        ingredients: ['Rice', 'Vegetables'],
        knownAllergens: [],
        handlingNotes: 'Completed demo record.',
        safetyConfirmed: true,
        disclaimerAccepted: true,
      },
      status: 'completed' as const,
      isDemo: true,
      createdAt: daysAgo(d),
      updatedAt: daysAgo(d),
    })),
  ];

  const donationRequests: DonationRequest[] = [
    {
      id: 'req_colombo_1',
      donationId: 'don_colombo_rice',
      donationFoodName: 'Sri Lankan Vegetarian Rice & Curry Packs',
      donorId: 'usr_donor_colombo',
      receiverId: 'usr_receiver_colombo',
      receiverName: 'Fathima Rizwan',
      receiverOrganization: 'Colombo Community Care Kitchen (Demo)',
      receiverLocation: users[3].location,
      requestedQuantity: 15,
      approvedQuantity: 15,
      unit: 'portions',
      fulfillmentMethod: 'volunteer_delivery',
      notes: 'For evening community meal service in Maradana.',
      status: 'approved',
      isDemo: true,
      createdAt: hoursFromNow(-0.5),
      updatedAt: now,
    },
  ];

  const deliveries: Delivery[] = [
    {
      id: 'del_colombo_1',
      requestId: 'req_colombo_1',
      donationId: 'don_colombo_rice',
      foodName: 'Sri Lankan Vegetarian Rice & Curry Packs',
      quantity: 15,
      unit: 'portions',
      donorId: 'usr_donor_colombo',
      donorName: 'Ceylon Spice Kitchen (Demo)',
      receiverId: 'usr_receiver_colombo',
      receiverName: 'Colombo Community Care Kitchen (Demo)',
      volunteerId: 'usr_volunteer_colombo',
      volunteerName: 'Dilshan Fernando',
      pickupLocation: users[0].location,
      dropoffLocation: users[3].location,
      collectionInstructions: 'Ask for Chef Kasun at the rear service counter.',
      deliveryInstructions: 'Call Fathima upon arrival at Maradana gate.',
      pickupCode: '4829',
      deliveryCode: '7315',
      status: 'accepted',
      statusHistory: [
        { status: 'assigned', timestamp: hoursFromNow(-0.4), actorId: 'system', note: 'Auto-assigned to verified volunteer' },
        { status: 'accepted', timestamp: hoursFromNow(-0.2), actorId: 'usr_volunteer_colombo', note: 'Volunteer accepted route' },
      ],
      isDemo: true,
      createdAt: hoursFromNow(-0.4),
      updatedAt: now,
    },
  ];

  const impactRecords: ImpactRecord[] = [
    { id: 'imp_1', donationId: 'don_hist_1', requestId: 'req_h1', donorId: 'usr_donor_colombo', receiverId: 'usr_receiver_colombo', volunteerId: 'usr_volunteer_colombo', category: 'Rice and Curry', city: colombo.city, portionsDelivered: 34, weightKg: 14, estimatedCo2SavedKg: 35, isDemo: true, confirmedAt: daysAgo(1) },
    { id: 'imp_2', donationId: 'don_hist_3', requestId: 'req_h2', donorId: 'usr_donor_kandy', receiverId: 'usr_receiver_galle', category: 'Bakery Products', city: kandy.city, portionsDelivered: 38, weightKg: 15, estimatedCo2SavedKg: 37.5, isDemo: true, confirmedAt: daysAgo(3) },
    { id: 'imp_3', donationId: 'don_hist_5', requestId: 'req_h3', donorId: 'usr_donor_colombo', receiverId: 'usr_receiver_colombo', volunteerId: 'usr_volunteer_colombo', category: 'Rice and Curry', city: colombo.city, portionsDelivered: 42, weightKg: 17, estimatedCo2SavedKg: 42.5, isDemo: true, confirmedAt: daysAgo(5) },
    { id: 'imp_4', donationId: 'don_hist_7', requestId: 'req_h4', donorId: 'usr_donor_kandy', receiverId: 'usr_receiver_jaffna', category: 'Bakery Products', city: kurunegala.city, portionsDelivered: 46, weightKg: 18, estimatedCo2SavedKg: 45, isDemo: true, confirmedAt: daysAgo(7) },
    { id: 'imp_5', donationId: 'don_hist_10', requestId: 'req_h5', donorId: 'usr_donor_jaffna', receiverId: 'usr_receiver_jaffna', category: 'Fruits', city: jaffna.city, portionsDelivered: 50, weightKg: 20, estimatedCo2SavedKg: 50, isDemo: true, confirmedAt: daysAgo(10) },
    { id: 'imp_6', donationId: 'don_hist_14', requestId: 'req_h6', donorId: 'usr_donor_colombo', receiverId: 'usr_receiver_galle', category: 'Vegetable Meals', city: galle.city, portionsDelivered: 54, weightKg: 22, estimatedCo2SavedKg: 55, isDemo: true, confirmedAt: daysAgo(14) },
    { id: 'imp_7', donationId: 'don_hist_15', requestId: 'req_h7', donorId: 'usr_donor_jaffna', receiverId: 'usr_receiver_jaffna', category: 'Hoppers', city: trinco.city, portionsDelivered: 58, weightKg: 23, estimatedCo2SavedKg: 57.5, isDemo: true, confirmedAt: daysAgo(15) },
    { id: 'imp_8', donationId: 'don_hist_21', requestId: 'req_h8', donorId: 'usr_donor_colombo', receiverId: 'usr_receiver_colombo', category: 'Packaged Meals', city: batticaloa.city, portionsDelivered: 62, weightKg: 25, estimatedCo2SavedKg: 62.5, isDemo: true, confirmedAt: daysAgo(21) },
  ];

  const safetyReports: SafetyReport[] = [
    {
      id: 'rep_demo_1',
      donationId: 'don_colombo_rice',
      reporterId: 'usr_receiver_colombo',
      reporterName: 'Fathima Rizwan',
      severity: 'low',
      category: 'packaging_damage',
      description: 'Sample resolved report: One outer carton corner dented during transit; inner food seals intact.',
      status: 'resolved',
      adminNotes: 'Verified inner meal containers remained sealed. Reminder sent to pack outer cartons upright.',
      createdAt: daysAgo(2),
      updatedAt: daysAgo(1),
    },
  ];

  await dbStore.withLock((db) => {
    db.users = users;
    db.donations = donations;
    db.donationRequests = donationRequests;
    db.deliveries = deliveries;
    db.impactRecords = impactRecords;
    db.safetyReports = safetyReports;
    db.systemSettings = DEFAULT_SYSTEM_SETTINGS;
    db.notifications = [
      {
        id: 'notif_demo_1',
        userId: 'usr_donor_colombo',
        type: 'request_received',
        title: 'Approved allocation for 15 portions',
        message: 'Colombo Community Care Kitchen (Demo) is scheduled for pickup by volunteer Dilshan Fernando.',
        relatedId: 'del_colombo_1',
        read: false,
        createdAt: hoursFromNow(-0.2),
      },
      {
        id: 'notif_demo_2',
        userId: 'usr_receiver_colombo',
        type: 'delivery_assigned',
        title: 'Volunteer assigned for your food request',
        message: 'Dilshan Fernando accepted delivery for Sri Lankan Vegetarian Rice & Curry Packs.',
        relatedId: 'del_colombo_1',
        read: false,
        createdAt: hoursFromNow(-0.2),
      },
      {
        id: 'notif_demo_3',
        userId: 'usr_volunteer_colombo',
        type: 'delivery_assigned',
        title: 'Active delivery in Colombo 03 -> Maradana',
        message: 'Pickup 15 portions from Ceylon Spice Kitchen (Demo). Pickup code: 4829.',
        relatedId: 'del_colombo_1',
        read: false,
        createdAt: hoursFromNow(-0.2),
      },
    ];
    db.activityLogs = [
      {
        id: 'log_seed_1',
        actorId: 'system',
        actorRole: 'system',
        action: 'SEED_DEMO_DATASET',
        targetType: 'system',
        targetId: 'replate',
        details: 'Initialized Sri Lanka competition demonstration dataset.',
        createdAt: now,
      },
    ];
  });
}

if (process.argv[1]?.endsWith('seed.ts')) {
  ensureSeeded(true)
    .then(() => {
      console.log('RePlate demonstration dataset seeded successfully.');
      process.exit(0);
    })
    .catch((err) => {
      console.error('Seed failed:', err);
      process.exit(1);
    });
}
