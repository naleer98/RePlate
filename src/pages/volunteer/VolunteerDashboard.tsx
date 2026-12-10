import React, { useEffect, useState } from 'react';
import { Truck, Navigation, CheckCircle2, AlertTriangle, MapPin } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { Input, Select } from '@/components/ui/FormControls';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, SuccessBanner } from '@/components/ui/FeedbackStates';
import { useApp } from '@/contexts/AppContext';
import type { DeliveryStatus, DeliveryView } from '@shared/types';

export function VolunteerDashboard() {
  const { user, refreshUser } = useApp();
  const [deliveries, setDeliveries] = useState<DeliveryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [otpInputs, setOtpInputs] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ deliveries: DeliveryView[] }>('/api/deliveries');
      setDeliveries(res.deliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load deliveries');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleAvailability = async () => {
    if (!user) return;
    await apiFetch('/api/auth/me', {
      method: 'PATCH',
      body: JSON.stringify({ volunteerAvailable: !user.volunteerAvailable }),
    });
    await refreshUser();
  };

  const acceptDelivery = async (id: string) => {
    try {
      await apiFetch(`/api/deliveries/${id}/accept`, { method: 'POST' });
      setFeedback('Delivery accepted!');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not accept delivery');
    }
  };

  const updateStatus = async (id: string, status: DeliveryStatus, shareLocation = false) => {
    setError(null);
    let liveCoords: { liveLat?: number; liveLng?: number } = {};
    if (shareLocation && navigator.geolocation) {
      await new Promise<void>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            liveCoords = { liveLat: pos.coords.latitude, liveLng: pos.coords.longitude };
            resolve();
          },
          () => resolve(),
          { timeout: 3000 }
        );
      });
    }

    try {
      await apiFetch(`/api/deliveries/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({
          status,
          verificationCode: otpInputs[id] || undefined,
          ...liveCoords,
        }),
      });
      setFeedback(`Delivery status updated to ${status.replace(/_/g, ' ')}.`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const completedCount = deliveries.filter((d) => ['delivered', 'receipt_confirmed'].includes(d.status)).length;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title text-[#172B22]">
            Volunteer Dashboard — {user?.fullName}
          </h1>
          <p className="text-sm text-[#66736A]">
            Manage food rescue pickups, navigation routes, and verification codes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <Select
            aria-label="Vehicle type"
            value={user?.vehicleType || 'motorcycle'}
            onChange={async (e) => {
              await apiFetch('/api/auth/me', {
                method: 'PATCH',
                body: JSON.stringify({ vehicleType: e.target.value }),
              });
              refreshUser();
            }}
            options={[
              { value: 'bicycle', label: 'Bicycle' },
              { value: 'motorcycle', label: 'Motorcycle' },
              { value: 'three_wheeler', label: 'Three-Wheeler' },
              { value: 'car', label: 'Car' },
              { value: 'van', label: 'Van' },
            ]}
          />
          <Button
            variant={user?.volunteerAvailable !== false ? 'primary' : 'outline'}
            onClick={toggleAvailability}
          >
            {user?.volunteerAvailable !== false ? 'Available for Deliveries' : 'Paused'}
          </Button>
        </div>
      </div>

      {feedback && <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />}
      {error && <ErrorState message={error} onRetry={load} />}

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
        <div className="surface-card p-4">
          <p className="text-xs text-[#66736A]">Active / Assigned</p>
          <p className="text-2xl font-bold text-[#205B32]">
            {deliveries.filter((d) => !['delivered', 'receipt_confirmed', 'cancelled'].includes(d.status)).length}
          </p>
        </div>
        <div className="surface-card p-4">
          <p className="text-xs text-[#66736A]">Completed Deliveries</p>
          <p className="text-2xl font-bold text-[#16803D]">{completedCount}</p>
        </div>
        <div className="surface-card p-4 col-span-2 sm:col-span-1">
          <p className="text-xs text-[#66736A]">Verification</p>
          <div className="mt-1">
            <StatusBadge status={user?.verificationStatus || 'pending'} />
          </div>
        </div>
      </div>

      {loading ? (
        <p className="text-sm text-[#66736A]">Loading deliveries...</p>
      ) : deliveries.length === 0 ? (
        <EmptyState
          icon={Truck}
          title="No delivery assignments available"
          description="When donors approve deliveries in your city, assignments will appear here."
        />
      ) : (
        <div className="space-y-4">
          {deliveries.map((d) => (
            <div key={d.id} className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="font-bold text-lg text-[#172B22]">{d.foodName}</h2>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="text-sm text-[#66736A] mt-1">
                    {d.quantity} {d.unit} · From <strong>{d.donorName}</strong> ({d.pickupLocation.generalArea}) →{' '}
                    <strong>{d.receiverName}</strong> ({d.dropoffLocation.generalArea})
                  </p>
                </div>

                <a
                  href={`https://www.google.com/maps/dir/?api=1&origin=${d.pickupLocation.lat},${d.pickupLocation.lng}&destination=${d.dropoffLocation.lat},${d.dropoffLocation.lng}`}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Button variant="secondary" size="sm" leftIcon={<Navigation className="w-4 h-4" />}>
                    Google Maps Route
                  </Button>
                </a>
              </div>

              {(d.collectionInstructions || d.deliveryInstructions) && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  {d.collectionInstructions && (
                    <div className="rounded-xl bg-[#FFF8EC] p-3 border border-[#E3E9E2]">
                      <strong>Pickup:</strong> {d.collectionInstructions}
                    </div>
                  )}
                  {d.deliveryInstructions && (
                    <div className="rounded-xl bg-[#FFF8EC] p-3 border border-[#E3E9E2]">
                      <strong>Dropoff:</strong> {d.deliveryInstructions}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#E3E9E2]">
                {d.status === 'assigned' && (
                  <>
                    <Button size="sm" variant="primary" onClick={() => acceptDelivery(d.id)}>
                      Accept Delivery
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => updateStatus(d.id, 'cancelled')}>
                      Decline
                    </Button>
                  </>
                )}

                {d.status === 'accepted' && (
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<MapPin className="w-4 h-4" />}
                    onClick={() => updateStatus(d.id, 'travelling_to_pickup', true)}
                  >
                    Start Travelling to Pickup
                  </Button>
                )}

                {['accepted', 'travelling_to_pickup'].includes(d.status) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label="Pickup verification code"
                      placeholder="Donor pickup code"
                      value={otpInputs[d.id] || ''}
                      onChange={(e) => setOtpInputs((p) => ({ ...p, [d.id]: e.target.value }))}
                      className="w-44"
                    />
                    <Button size="sm" variant="accent" onClick={() => updateStatus(d.id, 'collected')}>
                      Confirm Pickup
                    </Button>
                  </div>
                )}

                {d.status === 'collected' && (
                  <Button size="sm" variant="primary" onClick={() => updateStatus(d.id, 'in_transit', true)}>
                    Mark In Transit
                  </Button>
                )}

                {['collected', 'in_transit'].includes(d.status) && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Input
                      aria-label="Delivery verification code"
                      placeholder="Receiver delivery code"
                      value={otpInputs[d.id] || ''}
                      onChange={(e) => setOtpInputs((p) => ({ ...p, [d.id]: e.target.value }))}
                      className="w-44"
                    />
                    <Button
                      size="sm"
                      variant="primary"
                      leftIcon={<CheckCircle2 className="w-4 h-4" />}
                      onClick={() => updateStatus(d.id, 'delivered')}
                    >
                      Confirm Delivery
                    </Button>
                  </div>
                )}

                {!['delivered', 'receipt_confirmed', 'cancelled'].includes(d.status) && (
                  <Button
                    size="sm"
                    variant="ghost"
                    leftIcon={<AlertTriangle className="w-4 h-4 text-[#DC2626]" />}
                    onClick={() => updateStatus(d.id, 'issue_reported')}
                  >
                    Report Issue
                  </Button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
