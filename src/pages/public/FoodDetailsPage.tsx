import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, Clock, MapPin, Package, ShieldAlert, Thermometer } from 'lucide-react';
import { apiFetch, formatColomboDateTime } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Input, Select, Textarea } from '@/components/ui/FormControls';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, SkeletonCard, SuccessBanner } from '@/components/ui/FeedbackStates';
import { useApp } from '@/contexts/AppContext';
import type { Donation } from '@shared/types';

export function FoodDetailsPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const { user, isOnline } = useApp();
  const navigate = useNavigate();

  const [donation, setDonation] = useState<Donation | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [qty, setQty] = useState(5);
  const [method, setMethod] = useState<'self_pickup' | 'volunteer_delivery'>('self_pickup');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [reportOpen, setReportOpen] = useState(false);
  const [reportSeverity, setReportSeverity] = useState('medium');
  const [reportCategory, setReportCategory] = useState('spoilage_concern');
  const [reportDesc, setReportDesc] = useState('');

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiFetch<{ donation: Donation }>(`/api/donations/${id}`)
      .then((res) => {
        setDonation(res.donation);
        setQty(Math.min(5, Math.max(1, res.donation.remainingQuantity)));
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Donation not found'))
      .finally(() => setLoading(false));
  }, [id]);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donation) return;
    if (!user) {
      navigate('/login');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await apiFetch('/api/requests', {
        method: 'POST',
        body: JSON.stringify({
          donationId: donation.id,
          requestedQuantity: Number(qty),
          fulfillmentMethod: method,
        }),
      });
      setFeedback('Food request submitted! Track approval in your Receiver Dashboard.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to request food');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitSafetyReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!donation) return;
    try {
      await apiFetch(`/api/donations/${donation.id}/report-safety`, {
        method: 'POST',
        body: JSON.stringify({
          severity: reportSeverity,
          category: reportCategory,
          description: reportDesc,
        }),
      });
      setReportOpen(false);
      setReportDesc('');
      setFeedback('Safety report submitted to RePlate Administrators.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit safety report');
    }
  };

  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <SkeletonCard />
      </div>
    );
  }
  if (!donation) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10">
        <ErrorState message={error || 'Donation not found'} />
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {feedback && <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />}
      {error && <ErrorState message={error} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-3xl overflow-hidden border border-[#E3E9E2] bg-white">
            <img
              src={donation.imageUrls[0] || '/images/sri-lankan-rice-curry.jpg'}
              alt={donation.foodName}
              className="w-full h-72 sm:h-96 object-cover"
            />
          </div>

          <div className="surface-card p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <StatusBadge status={donation.status} />
              <span className="text-xs font-semibold text-[#205B32] bg-[#EAF4E5] px-3 py-1 rounded-full">
                {donation.category}
              </span>
            </div>

            <h1 className="page-title text-[#172B22]">{donation.foodName}</h1>
            <p className="text-sm font-medium text-[#66736A]">
              Listed by {donation.donorOrganization || donation.donorName}
            </p>
            <p className="text-base text-[#172B22] leading-relaxed">{donation.description}</p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 text-sm">
              <div className="rounded-xl bg-[#FFF8EC] border border-[#E3E9E2] p-3.5 flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#205B32] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Location</p>
                  <p className="text-[#66736A]">{donation.location.generalArea}</p>
                  {donation.location.exactAddress && (
                    <p className="text-xs text-[#205B32] mt-1 font-medium">
                      Exact Address: {donation.location.exactAddress}
                    </p>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#FFF8EC] border border-[#E3E9E2] p-3.5 flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Deadlines (Asia/Colombo)</p>
                  <p className="text-xs text-[#66736A]">
                    Collect by: {formatColomboDateTime(donation.safety.collectionDeadline)}
                  </p>
                  <p className="text-xs text-[#66736A]">
                    Safe use by: {formatColomboDateTime(donation.safety.safeUseDeadline)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Safety Declaration + Request Form */}
        <div className="lg:col-span-5 space-y-5">
          <div className="surface-card p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#205B32]">Mandatory Food Safety Declaration</h2>

            <dl className="space-y-2.5 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-[#66736A]">Prepared</dt>
                <dd className="font-medium">
                  {donation.safety.preparationDate} at {donation.safety.preparationTime}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#66736A] flex items-center gap-1">
                  <Thermometer className="w-3.5 h-3.5" /> {t('food.storage')}
                </dt>
                <dd className="font-medium capitalize">
                  {donation.safety.storageCondition.replace(/_/g, ' ')}{' '}
                  {donation.safety.storageTemperature ? `(${donation.safety.storageTemperature})` : ''}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-[#66736A] flex items-center gap-1">
                  <Package className="w-3.5 h-3.5" /> {t('food.packaging')}
                </dt>
                <dd className="font-medium capitalize">
                  {donation.safety.packagingCondition.replace(/_/g, ' ')}
                </dd>
              </div>
              <div>
                <dt className="text-[#66736A]">{t('food.ingredients')}</dt>
                <dd className="font-medium mt-0.5">{donation.safety.ingredients.join(', ') || 'Not specified'}</dd>
              </div>
              <div className="rounded-xl bg-[#FFF8EC] border border-[#F5A623]/40 p-3">
                <dt className="text-xs font-bold text-[#B45309] flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" /> {t('food.allergens')}
                </dt>
                <dd className="text-sm font-semibold text-[#172B22] mt-0.5">
                  {donation.safety.knownAllergens.join(', ') || t('food.noAllergens')}
                </dd>
              </div>
            </dl>

            <p className="text-xs text-[#66736A]">{t('food.safetyNote')}</p>
          </div>

          {['active', 'partially_allocated'].includes(donation.status) && donation.remainingQuantity > 0 && (
            <form onSubmit={handleRequest} className="surface-card p-6 space-y-4">
              <h2 className="text-lg font-bold text-[#172B22]">
                {t('food.requestFood')} ({donation.remainingQuantity} {donation.unit} left)
              </h2>
              <Input
                label={`Quantity (${donation.unit})`}
                type="number"
                min={1}
                max={donation.remainingQuantity}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                required
              />
              <Select
                label="Fulfillment Method"
                value={method}
                onChange={(e) => setMethod(e.target.value as 'self_pickup' | 'volunteer_delivery')}
                options={[
                  { value: 'self_pickup', label: 'Self Pickup' },
                  { value: 'volunteer_delivery', label: 'Volunteer Delivery' },
                ]}
              />
              <Button type="submit" variant="primary" className="w-full" loading={submitting} disabled={!isOnline}>
                {user ? t('food.requestFood') : 'Login to Request Food'}
              </Button>
            </form>
          )}

          {user && (
            <Button
              variant="outline"
              size="sm"
              className="w-full"
              leftIcon={<ShieldAlert className="w-4 h-4 text-[#DC2626]" />}
              onClick={() => setReportOpen(true)}
            >
              Report Food Safety Concern
            </Button>
          )}
        </div>
      </div>

      <Modal open={reportOpen} onClose={() => setReportOpen(false)} title="Report Food Safety Concern">
        <form onSubmit={handleSubmitSafetyReport} className="space-y-4">
          <Select
            label="Severity"
            value={reportSeverity}
            onChange={(e) => setReportSeverity(e.target.value)}
            options={[
              { value: 'low', label: 'Low' },
              { value: 'medium', label: 'Medium' },
              { value: 'high', label: 'High' },
              { value: 'critical', label: 'Critical (Flags listing immediately)' },
            ]}
          />
          <Select
            label="Category"
            value={reportCategory}
            onChange={(e) => setReportCategory(e.target.value)}
            options={[
              { value: 'spoilage_concern', label: 'Spoilage / Temperature Concern' },
              { value: 'allergen_mismatch', label: 'Allergen Information Issue' },
              { value: 'packaging_damage', label: 'Packaging Damage' },
              { value: 'late_collection', label: 'Late Collection' },
              { value: 'other', label: 'Other' },
            ]}
          />
          <Textarea
            label="Details"
            value={reportDesc}
            onChange={(e) => setReportDesc(e.target.value)}
            required
            placeholder="Describe the safety concern clearly..."
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReportOpen(false)}>Cancel</Button>
            <Button type="submit" variant="danger">Submit Report</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
