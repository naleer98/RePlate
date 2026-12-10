import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Sparkles, AlertTriangle, Upload, CheckCircle2, Loader2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  COMMON_ALLERGENS,
  FOOD_CATEGORIES,
  PACKAGING_CONDITIONS,
  SRI_LANKA_CITIES,
  STORAGE_CONDITIONS,
} from '@shared/constants';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Select, Textarea } from '@/components/ui/FormControls';
import { ErrorState, SuccessBanner } from '@/components/ui/FeedbackStates';
import { useApp } from '@/contexts/AppContext';
import type { FoodCategory, PackagingCondition, StorageCondition } from '@shared/types';

interface ScanSuggestion {
  likelyFoodName: string;
  suggestedCategory: string;
  visibleCharacteristics: string[];
  possibleDietaryTags: string[];
  descriptionEn: string;
  descriptionTa: string;
  descriptionSi: string;
  unclearImage: boolean;
  unclearReason?: string;
  safetyDisclaimer: string;
  modelUsed: string;
}

function defaultDeadlineIso(hoursAhead: number): string {
  const dt = new Date(Date.now() + hoursAhead * 3600 * 1000);
  // Format as yyyy-MM-ddTHH:mm for datetime-local input
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
}

export function CreateDonationPage() {
  const { user, systemStatus, isOnline, voiceDraftDonation, setVoiceDraftDonation } = useApp();
  const navigate = useNavigate();

  const [foodName, setFoodName] = useState('');
  const [category, setCategory] = useState<FoodCategory>('Rice and Curry');
  const [description, setDescription] = useState('');
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [totalQuantity, setTotalQuantity] = useState(20);
  const [unit, setUnit] = useState<'portions' | 'kg' | 'packets' | 'loaves' | 'boxes'>('portions');
  const [portions, setPortions] = useState(20);
  const [estimatedWeightKg, setEstimatedWeightKg] = useState(8);
  const [isVegetarian, setIsVegetarian] = useState(true);
  const [deliveryPreference, setDeliveryPreference] = useState<'pickup_only' | 'volunteer_delivery' | 'either'>('either');
  const [availablePickupTime, setAvailablePickupTime] = useState('Today 14:00 – 18:00');

  const [city, setCity] = useState(user?.location.city || 'Colombo');
  const [generalArea, setGeneralArea] = useState(user?.location.generalArea || '');
  const [exactAddress, setExactAddress] = useState(user?.location.exactAddress || '');

  // Safety declaration
  const [preparationDate, setPreparationDate] = useState(new Date().toISOString().slice(0, 10));
  const [preparationTime, setPreparationTime] = useState('11:00');
  const [collectionDeadline, setCollectionDeadline] = useState(defaultDeadlineIso(4));
  const [safeUseDeadline, setSafeUseDeadline] = useState(defaultDeadlineIso(6));
  const [storageCondition, setStorageCondition] = useState<StorageCondition>('hot_held');
  const [storageTemperature, setStorageTemperature] = useState('');
  const [packagingCondition, setPackagingCondition] = useState<PackagingCondition>('individual_meal_packs');
  const [ingredientsText, setIngredientsText] = useState('');
  const [knownAllergens, setKnownAllergens] = useState<string[]>([]);
  const [handlingNotes, setHandlingNotes] = useState('');
  const [safetyConfirmed, setSafetyConfirmed] = useState(false);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);

  // AI Scanner state
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<ScanSuggestion | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [donorEditedAi, setDonorEditedAi] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (voiceDraftDonation) {
      if (voiceDraftDonation.foodName) setFoodName(String(voiceDraftDonation.foodName));
      if (voiceDraftDonation.category) setCategory(voiceDraftDonation.category as FoodCategory);
      if (voiceDraftDonation.portions) {
        const p = Number(voiceDraftDonation.portions);
        setPortions(p);
        setTotalQuantity(p);
        setEstimatedWeightKg(Math.round(p * 0.38 * 10) / 10);
      }
      if (voiceDraftDonation.city) setCity(String(voiceDraftDonation.city));
      if (typeof voiceDraftDonation.isVegetarian === 'boolean') setIsVegetarian(voiceDraftDonation.isVegetarian);
      setVoiceDraftDonation(null);
    }
  }, [voiceDraftDonation, setVoiceDraftDonation]);

  const handleImageUploadAndScan = async (file: File, runAiScan: boolean) => {
    setError(null);
    setScanError(null);

    const fdUpload = new FormData();
    fdUpload.append('image', file);
    try {
      const uploaded = await apiFetch<{ imageUrl: string }>('/api/donations/upload-image', {
        method: 'POST',
        body: fdUpload,
      });
      setImageUrls((prev) => [uploaded.imageUrl, ...prev.slice(0, 3)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Image upload failed');
      return;
    }

    if (!runAiScan) return;
    if (!systemStatus.geminiConfigured) {
      setScanError('Gemini API key is not configured on the server. Photo uploaded; please enter food details manually.');
      return;
    }

    setScanning(true);
    const fdScan = new FormData();
    fdScan.append('image', file);
    try {
      const res = await apiFetch<{ result: ScanSuggestion }>('/api/ai/scan-food', {
        method: 'POST',
        body: fdScan,
      });
      setScanResult(res.result);
      if (!res.result.unclearImage) {
        setFoodName(res.result.likelyFoodName);
        if (FOOD_CATEGORIES.includes(res.result.suggestedCategory as FoodCategory)) {
          setCategory(res.result.suggestedCategory as FoodCategory);
        }
        setDescription(res.result.descriptionEn);
        setIsVegetarian(res.result.possibleDietaryTags.includes('vegetarian'));
      }
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'AI Food Scanner failed. Please enter details manually.');
    } finally {
      setScanning(false);
    }
  };

  const toggleAllergen = (allergen: string) => {
    setKnownAllergens((prev) =>
      prev.includes(allergen) ? prev.filter((a) => a !== allergen) : [...prev, allergen]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setError('Cannot publish a donation while offline.');
      return;
    }
    setSubmitting(true);
    setError(null);

    const cityObj = SRI_LANKA_CITIES.find((c) => c.city === city) || SRI_LANKA_CITIES[0];

    try {
      await apiFetch('/api/donations', {
        method: 'POST',
        body: JSON.stringify({
          foodName,
          category,
          description,
          imageUrls,
          totalQuantity: Number(totalQuantity),
          unit,
          portions: Number(portions),
          estimatedWeightKg: Number(estimatedWeightKg),
          dietaryTags: isVegetarian ? ['vegetarian'] : ['non_vegetarian'],
          isVegetarian,
          deliveryPreference,
          availablePickupTime,
          location: {
            city: cityObj.city,
            district: cityObj.district,
            generalArea: generalArea || cityObj.city,
            exactAddress: exactAddress || undefined,
            lat: cityObj.lat,
            lng: cityObj.lng,
          },
          safety: {
            preparationDate,
            preparationTime,
            collectionDeadline: new Date(collectionDeadline).toISOString(),
            safeUseDeadline: new Date(safeUseDeadline).toISOString(),
            storageCondition,
            storageTemperature: storageTemperature || undefined,
            packagingCondition,
            ingredients: ingredientsText
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean),
            knownAllergens,
            handlingNotes,
            safetyConfirmed,
            disclaimerAccepted,
          },
          aiMetadata: scanResult
            ? {
                scannedWithGemini: true,
                modelUsed: scanResult.modelUsed,
                confidenceNote: scanResult.safetyDisclaimer,
                donorEdited: donorEditedAi,
              }
            : undefined,
        }),
      });
      setSuccess('Food donation published and checked for safety eligibility!');
      window.setTimeout(() => navigate('/donor'), 900);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish donation');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="page-title text-[#172B22]">Donate Surplus Food</h1>
        <p className="text-sm text-[#66736A] mt-1">
          Use the Gemini AI Food Scanner to pre-fill details from a photograph, then verify all food safety declarations.
        </p>
      </div>

      {success && <SuccessBanner message={success} />}
      {error && <ErrorState message={error} />}

      {/* AI Food Scanner Panel */}
      <section className="rounded-3xl bg-white border border-[#E3E9E2] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-[#205B32] flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-[#F5A623]" />
            AI Food Scanner (Gemini Multimodal)
          </h2>
          <span className="text-xs font-medium text-[#66736A]">
            {systemStatus.geminiVerified
              ? 'Gemini Connected & Verified'
              : systemStatus.geminiConfigured
                ? `Gemini Verification Failed (${systemStatus.geminiErrorCode || 'Error'})`
                : 'Manual upload mode (GEMINI_API_KEY not set)'}
          </span>
        </div>

        <div className="flex flex-wrap gap-3">
          <label className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-[#205B32] text-white text-sm font-medium cursor-pointer hover:bg-[#194827]">
            <Camera className="w-4 h-4" />
            <span>Upload & Scan Food Photo</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImageUploadAndScan(file, true);
              }}
            />
          </label>

          <label className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-[#E3E9E2] bg-white text-[#172B22] text-sm font-medium cursor-pointer hover:bg-[#FFF8EC]">
            <Upload className="w-4 h-4" />
            <span>Upload Photo Without AI</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleImageUploadAndScan(file, false);
              }}
            />
          </label>
        </div>

        {scanning && (
          <div className="rounded-2xl bg-[#EAF4E5] border border-[#C9DEC0] p-4 flex items-center gap-3 text-sm font-medium text-[#205B32]">
            <Loader2 className="w-5 h-5 animate-spin shrink-0" />
            <span>Analyzing food image with Gemini AI and generating English, Tamil & Sinhala descriptions...</span>
          </div>
        )}

        {scanError && (
          <p className="text-xs text-[#B45309] bg-[#FFF8EC] border border-[#F5A623]/40 rounded-xl p-3">
            {scanError}
          </p>
        )}

        {imageUrls.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {imageUrls.map((url, idx) => (
              <img key={idx} src={url} alt={`Uploaded food ${idx + 1}`} className="w-24 h-24 rounded-xl object-cover border border-[#E3E9E2]" />
            ))}
          </div>
        )}

        {scanResult && (
          <div className="rounded-2xl bg-[#FFF8EC] border border-[#F5A623]/50 p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#205B32] flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                AI Suggestions ({scanResult.modelUsed})
              </span>
              <button type="button" onClick={() => setScanResult(null)} className="underline text-[#66736A] cursor-pointer">
                Dismiss suggestions
              </button>
            </div>
            {scanResult.unclearImage ? (
              <p className="text-[#DC2626] font-medium">Unclear image: {scanResult.unclearReason}</p>
            ) : (
              <>
                <p><strong>Visible characteristics:</strong> {scanResult.visibleCharacteristics.join(', ')}</p>
                <p><strong>Tamil suggestion:</strong> {scanResult.descriptionTa}</p>
                <p><strong>Sinhala suggestion:</strong> {scanResult.descriptionSi}</p>
              </>
            )}
            <p className="text-[#B45309] font-medium pt-1">{scanResult.safetyDisclaimer}</p>
          </div>
        )}
      </section>

      {/* Main Donation + Mandatory Safety Form */}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#172B22]">1. Food Details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Food Name"
              value={foodName}
              onChange={(e) => {
                setFoodName(e.target.value);
                if (scanResult) setDonorEditedAi(true);
              }}
              required
              placeholder="e.g., Vegetarian Rice and Curry Packs"
            />
            <Select
              label="Food Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as FoodCategory)}
              options={FOOD_CATEGORIES.map((c) => ({ value: c, label: c }))}
            />
          </div>

          <Textarea
            label="Food Description"
            value={description}
            onChange={(e) => {
              setDescription(e.target.value);
              if (scanResult) setDonorEditedAi(true);
            }}
            required
            placeholder="Describe dishes, preparation style, and container type..."
          />

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Input
              label="Available Quantity"
              type="number"
              min={1}
              value={totalQuantity}
              onChange={(e) => setTotalQuantity(Number(e.target.value))}
              required
            />
            <Select
              label="Unit"
              value={unit}
              onChange={(e) => setUnit(e.target.value as typeof unit)}
              options={[
                { value: 'portions', label: 'Portions' },
                { value: 'packets', label: 'Packets' },
                { value: 'kg', label: 'Kilograms (kg)' },
                { value: 'loaves', label: 'Loaves' },
                { value: 'boxes', label: 'Boxes' },
              ]}
            />
            <Input
              label="Number of Portions"
              type="number"
              min={1}
              value={portions}
              onChange={(e) => setPortions(Number(e.target.value))}
              required
            />
            <Input
              label="Est. Weight (kg)"
              type="number"
              step="0.5"
              min={0.5}
              value={estimatedWeightKg}
              onChange={(e) => setEstimatedWeightKg(Number(e.target.value))}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
            <Checkbox
              label="This food is vegetarian"
              checked={isVegetarian}
              onChange={(e) => setIsVegetarian(e.target.checked)}
            />
            <Select
              label="Delivery Preference"
              value={deliveryPreference}
              onChange={(e) => setDeliveryPreference(e.target.value as typeof deliveryPreference)}
              options={[
                { value: 'either', label: 'Self Pickup or Volunteer Delivery' },
                { value: 'pickup_only', label: 'Receiver Pickup Only' },
                { value: 'volunteer_delivery', label: 'Volunteer Delivery Preferred' },
              ]}
            />
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#172B22]">2. Pickup Location & Window</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Select
              label="City / District"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={SRI_LANKA_CITIES.map((c) => ({ value: c.city, label: c.city }))}
            />
            <Input
              label="General Neighbourhood (Publicly Visible)"
              value={generalArea}
              onChange={(e) => setGeneralArea(e.target.value)}
              required
              placeholder="e.g., Colombo 03 — Kollupitiya"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Exact Collection Address (Private to Approved Participants)"
              value={exactAddress}
              onChange={(e) => setExactAddress(e.target.value)}
              placeholder="Street number, gate/counter instructions"
            />
            <Input
              label="Available Pickup Window"
              value={availablePickupTime}
              onChange={(e) => setAvailablePickupTime(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#205B32] flex items-center gap-2">
            <AlertTriangle className="w-5 h-5 text-[#B45309]" />
            3. Mandatory Food Safety Declaration
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <Input label="Preparation Date" type="date" value={preparationDate} onChange={(e) => setPreparationDate(e.target.value)} required />
            <Input label="Preparation Time" type="time" value={preparationTime} onChange={(e) => setPreparationTime(e.target.value)} required />
            <Input label="Collection Deadline" type="datetime-local" value={collectionDeadline} onChange={(e) => setCollectionDeadline(e.target.value)} required />
            <Input label="Safe-Use Deadline" type="datetime-local" value={safeUseDeadline} onChange={(e) => setSafeUseDeadline(e.target.value)} required />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Storage Condition"
              value={storageCondition}
              onChange={(e) => setStorageCondition(e.target.value as StorageCondition)}
              options={STORAGE_CONDITIONS.map((s) => ({ value: s, label: s.replace(/_/g, ' ') }))}
            />
            <Input
              label="Storage Temp (if known)"
              value={storageTemperature}
              onChange={(e) => setStorageTemperature(e.target.value)}
              placeholder="e.g., 63°C or 4°C"
            />
            <Select
              label="Packaging Condition"
              value={packagingCondition}
              onChange={(e) => setPackagingCondition(e.target.value as PackagingCondition)}
              options={PACKAGING_CONDITIONS.map((p) => ({ value: p, label: p.replace(/_/g, ' ') }))}
            />
          </div>

          <Input
            label="Known Ingredients (comma-separated)"
            value={ingredientsText}
            onChange={(e) => setIngredientsText(e.target.value)}
            placeholder="Rice, red lentils, green beans, coconut milk"
          />

          <div>
            <p className="text-sm font-medium text-[#172B22] mb-2">Known Allergens (select all that apply)</p>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((allergen) => {
                const selected = knownAllergens.includes(allergen);
                return (
                  <button
                    key={allergen}
                    type="button"
                    onClick={() => toggleAllergen(allergen)}
                    aria-pressed={selected}
                    className={`px-3 py-1.5 rounded-full text-xs font-medium border cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#B45309] text-white border-[#B45309]'
                        : 'bg-[#FFF8EC] text-[#172B22] border-[#E3E9E2] hover:bg-[#EAF4E5]'
                    }`}
                  >
                    {allergen}
                  </button>
                );
              })}
            </div>
          </div>

          <Textarea
            label="Food Handling Notes"
            value={handlingNotes}
            onChange={(e) => setHandlingNotes(e.target.value)}
            placeholder="e.g., Freshly packed in sanitized containers, never served at buffet."
          />

          <div className="space-y-2.5 pt-2 border-t border-[#E3E9E2]">
            <Checkbox
              label="I confirm this food was handled hygienically, accurately represents the declared preparation time, storage, and allergens, and is safe for timely redistribution."
              checked={safetyConfirmed}
              onChange={(e) => setSafetyConfirmed(e.target.checked)}
            />
            <Checkbox
              label="I acknowledge that RePlate coordinates surplus food sharing and does not replace professional food safety inspection or legal compliance."
              checked={disclaimerAccepted}
              onChange={(e) => setDisclaimerAccepted(e.target.checked)}
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3">
          <Button variant="outline" onClick={() => navigate('/donor')}>Cancel</Button>
          <Button type="submit" variant="primary" size="lg" loading={submitting} disabled={!isOnline}>
            Publish Verified Donation
          </Button>
        </div>
      </form>
    </div>
  );
}
