import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { LayoutGrid, List, Map as MapIcon, LocateFixed } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { FOOD_CATEGORIES, SRI_LANKA_CITIES } from '@shared/constants';
import { SearchField, Select, Checkbox, Input } from '@/components/ui/FormControls';
import { Button } from '@/components/ui/Button';
import { FoodCard } from '@/components/FoodCard';
import { SriLankaMap } from '@/components/SriLankaMap';
import { EmptyState, ErrorState, SkeletonCard, SuccessBanner } from '@/components/ui/FeedbackStates';
import { Modal } from '@/components/ui/Modal';
import { useApp } from '@/contexts/AppContext';
import type { Donation } from '@shared/types';

function donationDeadline(donation: Donation): number {
  return Math.min(Date.parse(donation.safety.collectionDeadline), Date.parse(donation.safety.safeUseDeadline));
}

export function FindFoodPage() {
  const { t } = useTranslation();
  const { user, isOnline, refreshNotificationsCount } = useApp();
  const navigate = useNavigate();

  const [donations, setDonations] = useState<Array<Donation & { distanceKm?: number | null }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const donationRequest = useRef<AbortController | null>(null);
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'map'>('grid');

  const [q, setQ] = useState('');
  const [city, setCity] = useState('all');
  const [category, setCategory] = useState('all');
  const [vegetarianOnly, setVegetarianOnly] = useState(false);
  const [deliveryFilter, setDeliveryFilter] = useState('all');
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number; city?: string } | null>(null);
  const [locNotice, setLocNotice] = useState<string | null>(null);

  const [selectedDonation, setSelectedDonation] = useState<Donation | null>(null);
  const [reqQuantity, setReqQuantity] = useState(5);
  const [fulfillment, setFulfillment] = useState<'self_pickup' | 'volunteer_delivery'>('self_pickup');
  const [reqNotes, setReqNotes] = useState('');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqSuccess, setReqSuccess] = useState<string | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);

  const loadDonations = useCallback(async () => {
    donationRequest.current?.abort();
    const controller = new AbortController();
    donationRequest.current = controller;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('q', q.trim());
      if (city !== 'all') params.set('city', city);
      if (category !== 'all') params.set('category', category);
      if (vegetarianOnly) params.set('vegetarianOnly', 'true');
      if (deliveryFilter !== 'all') params.set('delivery', deliveryFilter);
      if (userCoords) {
        params.set('lat', String(userCoords.lat));
        params.set('lng', String(userCoords.lng));
      }
      const res = await apiFetch<{ donations: Array<Donation & { distanceKm?: number | null }> }>(
        `/api/donations?${params.toString()}`,
        { signal: controller.signal, cache: 'no-store' }
      );
      if (controller.signal.aborted) return;
      if (!Array.isArray(res?.donations)) throw new Error('Could not read the available food listings.');
      const now = Date.now();
      setDonations(res.donations.filter((donation) => donationDeadline(donation) > now));
    } catch (err) {
      if (controller.signal.aborted) return;
      setDonations([]);
      setError(err instanceof Error ? err.message : t('common.errorGeneric'));
    } finally {
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [q, city, category, vegetarianOnly, deliveryFilter, userCoords, t]);

  useEffect(() => {
    const timer = window.setTimeout(loadDonations, 220);
    return () => {
      window.clearTimeout(timer);
      donationRequest.current?.abort();
    };
  }, [loadDonations]);

  useEffect(() => {
    if (donations.length === 0) return;
    const nextDeadline = donations.reduce(
      (earliest, donation) => Math.min(earliest, donationDeadline(donation)),
      Infinity
    );
    const timer = window.setTimeout(() => {
      const now = Date.now();
      setDonations((current) => current.filter((donation) => donationDeadline(donation) > now));
      setSelectedDonation((current) => current && donationDeadline(current) > now ? current : null);
    }, Math.min(Math.max(0, nextDeadline - Date.now()), 2_147_483_647));
    return () => window.clearTimeout(timer);
  }, [donations]);

  const handleUseMyLocation = () => {
    setLocNotice(null);
    if (!navigator.geolocation) {
      setLocNotice('Location services unavailable in this browser. Please choose a city manually.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude, city: 'Current GPS' });
      },
      () => {
        setLocNotice('Location permission denied. Choose a city from the dropdown to filter nearby food.');
      }
    );
  };

  const handleOpenRequestModal = (donation: Donation) => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (user.role !== 'receiver' && user.role !== 'admin') {
      setReqError('Please sign in with a Food Receiver account to submit food requests.');
      return;
    }
    setSelectedDonation(donation);
    setReqQuantity(Math.min(10, donation.remainingQuantity));
    setFulfillment(donation.deliveryPreference === 'volunteer_delivery' ? 'volunteer_delivery' : 'self_pickup');
    setReqNotes('');
    setReqError(null);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDonation || !isOnline) return;
    setSubmittingReq(true);
    setReqError(null);
    try {
      await apiFetch('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          donationId: selectedDonation.id,
          requestedQuantity: Number(reqQuantity),
          fulfillmentMethod: fulfillment,
          notes: reqNotes,
        }),
      });
      await refreshNotificationsCount();
      setReqSuccess(`Request submitted for ${reqQuantity} ${selectedDonation.unit} of ${selectedDonation.foodName}.`);
      setSelectedDonation(null);
      loadDonations();
    } catch (err) {
      setReqError(err instanceof Error ? err.message : 'Could not submit request');
    } finally {
      setSubmittingReq(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title text-[#172B22]">{t('nav.findFood')}</h1>
          <p className="text-sm text-[#66736A] mt-1">{t('food.safetyNote')}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant={viewMode === 'grid' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('grid')}
            leftIcon={<LayoutGrid className="w-4 h-4" />}
          >
            Grid
          </Button>
          <Button
            variant={viewMode === 'list' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('list')}
            leftIcon={<List className="w-4 h-4" />}
          >
            List
          </Button>
          <Button
            variant={viewMode === 'map' ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setViewMode('map')}
            leftIcon={<MapIcon className="w-4 h-4" />}
          >
            Map
          </Button>
        </div>
      </div>

      {reqSuccess && <SuccessBanner message={reqSuccess} onDismiss={() => setReqSuccess(null)} />}
      {locNotice && (
        <div className="rounded-xl bg-[#FFF8EC] border border-[#F5A623]/40 px-4 py-2.5 text-xs text-[#B45309]">
          {locNotice}
        </div>
      )}

      {/* Filters */}
      <div className="surface-card p-4 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <SearchField value={q} onChange={setQ} placeholder={t('nav.searchPlaceholder')} />
          <Select
            aria-label="Filter by city"
            value={city}
            onChange={(e) => {
              const val = e.target.value;
              setCity(val);
              const found = SRI_LANKA_CITIES.find((c) => c.city === val);
              if (found) setUserCoords({ lat: found.lat, lng: found.lng, city: found.city });
            }}
            options={[
              { value: 'all', label: 'All Sri Lankan Cities' },
              ...SRI_LANKA_CITIES.map((c) => ({ value: c.city, label: c.city })),
            ]}
          />
          <Select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            options={[
              { value: 'all', label: 'All Food Categories' },
              ...FOOD_CATEGORIES.map((cat) => ({ value: cat, label: cat })),
            ]}
          />
          <Select
            aria-label="Filter by fulfillment"
            value={deliveryFilter}
            onChange={(e) => setDeliveryFilter(e.target.value)}
            options={[
              { value: 'all', label: 'Pickup or Delivery' },
              { value: 'pickup_only', label: 'Pickup Available' },
              { value: 'volunteer_delivery', label: 'Volunteer Delivery' },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <Checkbox
            label={t('food.vegetarian')}
            checked={vegetarianOnly}
            onChange={(e) => setVegetarianOnly(e.target.checked)}
          />
          <Button
            variant="secondary"
            size="sm"
            onClick={handleUseMyLocation}
            leftIcon={<LocateFixed className="w-4 h-4" />}
          >
            Use My Location
          </Button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadDonations} />}

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <SkeletonCard />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      ) : error ? null : donations.length === 0 ? (
        <EmptyState
          title={t('food.noFood')}
          description="Try clearing your search filters or selecting another Sri Lankan city."
        />
      ) : viewMode === 'map' ? (
        <SriLankaMap donations={donations} userLocation={userCoords} />
      ) : viewMode === 'list' ? (
        <div className="space-y-3">
          {donations.map((d) => (
            <div
              key={d.id}
              className="w-full min-w-0 overflow-hidden surface-card p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 w-full min-w-0 flex-1">
                <img
                  src={d.imageUrls[0] || '/images/sri-lankan-rice-curry.jpg'}
                  alt={d.foodName}
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover shrink-0"
                />
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-sm sm:text-base text-[#172B22] break-words line-clamp-2">{d.foodName}</h3>
                  <p className="text-xs text-[#66736A] break-words">
                    {d.location.generalArea} · {d.remainingQuantity} {d.unit} available
                    {d.distanceKm !== null && d.distanceKm !== undefined ? ` · ${d.distanceKm} km` : ''}
                  </p>
                  {d.safety.knownAllergens.length > 0 && (
                    <p className="text-xs text-[#B45309] mt-1 break-words">
                      {t('food.allergens')}: {d.safety.knownAllergens.join(', ')}
                    </p>
                  )}
                </div>
              </div>
              <Button variant="primary" size="sm" className="w-full sm:w-auto shrink-0" onClick={() => handleOpenRequestModal(d)}>
                {t('food.requestFood')}
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {donations.map((d) => (
            <FoodCard key={d.id} donation={d} onRequestClick={handleOpenRequestModal} />
          ))}
        </div>
      )}

      {/* Request Food Modal */}
      <Modal
        open={Boolean(selectedDonation)}
        onClose={() => setSelectedDonation(null)}
        title={selectedDonation ? `Request: ${selectedDonation.foodName}` : 'Request Food'}
        description={selectedDonation ? `${selectedDonation.remainingQuantity} ${selectedDonation.unit} remaining` : undefined}
      >
        {selectedDonation && (
          <form onSubmit={handleSubmitRequest} className="space-y-4">
            {reqError && (
              <p role="alert" className="text-sm text-[#DC2626] bg-[#FEF2F2] border border-[#FECACA] rounded-xl p-3">
                {reqError}
              </p>
            )}
            <Input
              label={`Quantity Needed (${selectedDonation.unit})`}
              type="number"
              min={1}
              max={selectedDonation.remainingQuantity}
              value={reqQuantity}
              onChange={(e) => setReqQuantity(Number(e.target.value))}
              required
            />
            <Select
              label="Fulfillment Method"
              value={fulfillment}
              onChange={(e) => setFulfillment(e.target.value as 'self_pickup' | 'volunteer_delivery')}
              options={
                selectedDonation.deliveryPreference === 'pickup_only'
                  ? [{ value: 'self_pickup', label: 'Self Pickup' }]
                  : selectedDonation.deliveryPreference === 'volunteer_delivery'
                    ? [{ value: 'volunteer_delivery', label: 'Volunteer Delivery' }]
                    : [
                        { value: 'self_pickup', label: 'Self Pickup' },
                        { value: 'volunteer_delivery', label: 'Volunteer Delivery' },
                      ]
              }
            />
            <Input
              label="Collection / Delivery Notes"
              value={reqNotes}
              onChange={(e) => setReqNotes(e.target.value)}
              placeholder="e.g., Community kitchen arrival time or contact instructions"
            />
            <div className="rounded-xl bg-[#FFF8EC] border border-[#E3E9E2] p-3 text-xs text-[#66736A]">
              Known allergens: <strong>{selectedDonation.safety.knownAllergens.join(', ') || t('food.noAllergens')}</strong>.{' '}
              {t('food.safetyNote')}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setSelectedDonation(null)}>
                {t('common.cancel')}
              </Button>
              <Button type="submit" variant="primary" loading={submittingReq} disabled={!isOnline}>
                {t('common.submit')}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
