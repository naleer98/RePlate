import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, CheckCircle2, Truck, XCircle } from 'lucide-react';
import { apiFetch, formatColomboDateTime } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { EmptyState, ErrorState, SuccessBanner } from '@/components/ui/FeedbackStates';
import { useApp } from '@/contexts/AppContext';
import type { DeliveryView, DonationRequest } from '@shared/types';

export function ReceiverDashboard() {
  const { user } = useApp();
  const [requests, setRequests] = useState<DonationRequest[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [reqRes, delRes] = await Promise.all([
        apiFetch<{ requests: DonationRequest[] }>('/api/requests'),
        apiFetch<{ deliveries: DeliveryView[] }>('/api/deliveries'),
      ]);
      setRequests(reqRes.requests);
      setDeliveries(delRes.deliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load receiver dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleConfirmReceipt = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/confirm-receipt`, { method: 'POST' });
      setFeedback('Receipt confirmed! Impact statistics updated.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not confirm receipt');
    }
  };

  const handleCancelRequest = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/cancel`, { method: 'POST' });
      setFeedback('Request cancelled and reserved food quantity restored.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not cancel request');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title text-[#172B22]">
            Receiver Dashboard — {user?.organizationName || user?.fullName}
          </h1>
          <p className="text-sm text-[#66736A]">
            Discover available food, manage your requests, track volunteer deliveries, and confirm receipt.
          </p>
        </div>
        <Link to="/find-food">
          <Button variant="primary" leftIcon={<Search className="w-4 h-4" />}>
            Find Available Food
          </Button>
        </Link>
      </div>

      {feedback && <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />}
      {error && <ErrorState message={error} onRetry={load} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-4">
          <h2 className="text-lg font-bold text-[#172B22]">My Food Requests</h2>
          {loading ? (
            <p className="text-sm text-[#66736A]">Loading requests...</p>
          ) : requests.length === 0 ? (
            <EmptyState
              title="No food requests yet"
              description="Browse verified food donations near your community to submit a request."
              action={
                <Link to="/find-food">
                  <Button variant="primary">Browse Available Food</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div key={r.id} className="surface-card p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="font-bold text-base text-[#172B22]">{r.donationFoodName}</h3>
                      <p className="text-xs text-[#66736A]">
                        Requested: {r.requestedQuantity} {r.unit} · {r.fulfillmentMethod.replace(/_/g, ' ')} ·{' '}
                        {formatColomboDateTime(r.createdAt)}
                      </p>
                    </div>
                    <StatusBadge status={r.status} />
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {r.status === 'approved' && (r.fulfillmentMethod === 'self_pickup' ||
                      deliveries.some((delivery) => delivery.requestId === r.id && ['delivered', 'receipt_confirmed'].includes(delivery.status))) && (
                      <Button
                        size="sm"
                        variant="primary"
                        leftIcon={<CheckCircle2 className="w-4 h-4" />}
                        onClick={() => handleConfirmReceipt(r.id)}
                      >
                        Confirm Receipt
                      </Button>
                    )}
                    {['pending', 'approved'].includes(r.status) && (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<XCircle className="w-4 h-4" />}
                        onClick={() => handleCancelRequest(r.id)}
                      >
                        Cancel Request
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-lg font-bold text-[#172B22] flex items-center gap-2">
            <Truck className="w-5 h-5 text-[#205B32]" />
            Delivery Tracking
          </h2>
          {deliveries.length === 0 ? (
            <EmptyState title="No active deliveries" description="Volunteer delivery tracking appears here once an approved request uses delivery." />
          ) : (
            <div className="space-y-3">
              {deliveries.map((d) => (
                <div key={d.id} className="surface-card p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-bold text-sm text-[#172B22]">{d.foodName}</h3>
                    <StatusBadge status={d.status} />
                  </div>
                  <p className="text-xs text-[#66736A]">
                    Volunteer: <strong>{d.volunteerName || 'Awaiting volunteer'}</strong>
                  </p>
                  <div className="rounded-xl bg-[#FFF8EC] border border-[#F5A623]/40 px-3 py-2 text-xs">
                    Delivery Verification Code: <strong className="text-[#205B32] text-sm">{d.deliveryCode}</strong>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
