import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  PlusCircle,
  Sparkles,
  TrendingDown,
  Package,
  ClipboardList,
  CheckCircle2,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch, formatColomboDateTime } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Modal } from '@/components/ui/Modal';
import { EmptyState, ErrorState, SuccessBanner } from '@/components/ui/FeedbackStates';
import { useApp } from '@/contexts/AppContext';
import type {
  DeliveryView,
  Donation,
  DonationRequest,
  SmartMatchRecommendation,
  WasteForecastResult,
} from '@shared/types';

export function DonorDashboard() {
  const { user } = useApp();
  const [donations, setDonations] = useState<Donation[]>([]);
  const [requests, setRequests] = useState<DonationRequest[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryView[]>([]);
  const [forecast, setForecast] = useState<WasteForecastResult | null>(null);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [tab, setTab] = useState<'overview' | 'donations' | 'requests' | 'forecast'>('overview');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const [matchModalDonation, setMatchModalDonation] = useState<Donation | null>(null);
  const [matches, setMatches] = useState<SmartMatchRecommendation[]>([]);
  const [loadingMatches, setLoadingMatches] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [donRes, reqRes, deliveryRes] = await Promise.all([
        apiFetch<{ donations: Donation[] }>('/api/donations?mine=true'),
        apiFetch<{ requests: DonationRequest[] }>('/api/requests'),
        apiFetch<{ deliveries: DeliveryView[] }>('/api/deliveries'),
      ]);
      setDonations(donRes.donations);
      setRequests(reqRes.requests);
      setDeliveries(deliveryRes.deliveries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load donor dashboard');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const loadForecast = async () => {
    setForecast(null);
    setForecastError(null);
    try {
      const res = await apiFetch<{ forecast: WasteForecastResult }>('/api/ai/waste-forecast');
      setForecast(res.forecast);
    } catch (err) {
      setForecastError(err instanceof Error ? err.message : 'Could not load the waste forecast');
    }
  };

  const handleApprove = async (reqId: string, approvedQuantity: number) => {
    setError(null);
    try {
      await apiFetch(`/api/requests/${reqId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ approvedQuantity }),
      });
      setFeedback('Request approved and quantity reserved transactionally.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not approve request');
    }
  };

  const handleReject = async (reqId: string) => {
    try {
      await apiFetch(`/api/requests/${reqId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ reason: 'Unable to fulfill at this time' }),
      });
      setFeedback('Request declined.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reject request');
    }
  };

  const handleWithdrawDonation = async (donId: string) => {
    try {
      await apiFetch(`/api/donations/${donId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'withdrawn' }),
      });
      setFeedback('Donation withdrawn from public listings.');
      loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not withdraw donation');
    }
  };

  const openSmartMatch = async (donation: Donation) => {
    setMatchModalDonation(donation);
    setLoadingMatches(true);
    setMatches([]);
    try {
      const res = await apiFetch<{ matches: SmartMatchRecommendation[] }>(
        `/api/ai/smart-match/${donation.id}`
      );
      setMatches(res.matches);
    } catch {
      // handled cleanly
    } finally {
      setLoadingMatches(false);
    }
  };

  const activeCount = donations.filter((d) => ['active', 'partially_allocated'].includes(d.status)).length;
  const completedCount = donations.filter((d) => d.status === 'completed').length;
  const pendingReqCount = requests.filter((r) => r.status === 'pending').length;
  const rescuedKg = Math.round(donations.filter((d) => d.status === 'completed').reduce((s, d) => s + d.estimatedWeightKg, 0) * 10) / 10;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title text-[#172B22]">
            Donor Dashboard — {user?.organizationName || user?.fullName}
          </h1>
          <p className="text-sm text-[#66736A]">
            Manage surplus listings, approve requests, view AI Smart Matching, and track waste forecasts.
          </p>
        </div>
        <Link to="/donor/create">
          <Button variant="primary" size="md" leftIcon={<PlusCircle className="w-4 h-4" />}>
            Donate Food & AI Scan
          </Button>
        </Link>
      </div>

      {feedback && <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />}
      {error && <ErrorState message={error} onRetry={loadAll} />}

      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Donations', value: donations.length },
          { label: 'Active Listings', value: activeCount },
          { label: 'Pending Requests', value: pendingReqCount },
          { label: 'Completed Weight (kg)', value: `${rescuedKg} kg (${completedCount} done)` },
        ].map((kpi, idx) => (
          <div key={idx} className="surface-card p-4 sm:p-5">
            <p className="text-xs font-medium text-[#66736A]">{kpi.label}</p>
            <p className="text-xl sm:text-2xl font-bold text-[#205B32] mt-1">{kpi.value}</p>
          </div>
        ))}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#E3E9E2] pb-3">
        {[
          { id: 'overview' as const, label: 'Overview', Icon: Package },
          { id: 'donations' as const, label: `My Donations (${donations.length})`, Icon: Package },
          { id: 'requests' as const, label: `Incoming Requests (${requests.length})`, Icon: ClipboardList },
          { id: 'forecast' as const, label: 'AI Waste Prediction', Icon: TrendingDown },
        ].map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => {
              if (item.id === 'forecast' && tab !== 'forecast') void loadForecast();
              setTab(item.id);
            }}
            leftIcon={<item.Icon className="w-4 h-4" />}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-[#66736A]">Loading donor records...</p>
      ) : (
        <>
          {(tab === 'overview' || tab === 'requests') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[#172B22]">Incoming Food Requests</h2>
              {requests.length === 0 ? (
                <EmptyState title="No food requests yet" description="Requests from verified receivers will appear here." />
              ) : (
                <div className="space-y-3">
                  {requests.map((r) => {
                    const pickupCode = r.status === 'approved'
                      ? deliveries.find((delivery) => delivery.requestId === r.id)?.pickupCode
                      : undefined;
                    return (
                    <div
                      key={r.id}
                      className="surface-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="font-bold text-sm text-[#172B22]">{r.donationFoodName}</h3>
                          <StatusBadge status={r.status} />
                        </div>
                        <p className="text-xs text-[#66736A] mt-1">
                          Requested by <strong>{r.receiverOrganization || r.receiverName}</strong> · {r.requestedQuantity} {r.unit} ·{' '}
                          {r.fulfillmentMethod.replace(/_/g, ' ')}
                        </p>
                        {r.notes && <p className="text-xs text-[#172B22] mt-1">Note: {r.notes}</p>}
                        {pickupCode && (
                          <p className="text-xs text-[#172B22] mt-1">Pickup verification code <strong>{pickupCode}</strong></p>
                        )}
                      </div>
                      {r.status === 'pending' && (
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            size="sm"
                            variant="primary"
                            leftIcon={<CheckCircle2 className="w-4 h-4" />}
                            onClick={() => handleApprove(r.id, r.requestedQuantity)}
                          >
                            Approve ({r.requestedQuantity})
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            leftIcon={<XCircle className="w-4 h-4" />}
                            onClick={() => handleReject(r.id)}
                          >
                            Decline
                          </Button>
                        </div>
                      )}
                    </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {(tab === 'overview' || tab === 'donations') && (
            <section className="space-y-3">
              <h2 className="text-lg font-bold text-[#172B22]">My Food Donations</h2>
              {donations.length === 0 ? (
                <EmptyState
                  title="No donations posted yet"
                  action={
                    <Link to="/donor/create">
                      <Button variant="primary">Create First Donation</Button>
                    </Link>
                  }
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {donations.map((d) => (
                    <div key={d.id} className="surface-card p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-base text-[#172B22]">{d.foodName}</h3>
                          <p className="text-xs text-[#66736A]">
                            {d.remainingQuantity}/{d.totalQuantity} {d.unit} remaining · Collect by{' '}
                            {formatColomboDateTime(d.safety.collectionDeadline)}
                          </p>
                        </div>
                        <StatusBadge status={d.status} />
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {['active', 'partially_allocated'].includes(d.status) && (
                          <>
                            <Button
                              size="sm"
                              variant="secondary"
                              leftIcon={<Sparkles className="w-4 h-4" />}
                              onClick={() => openSmartMatch(d)}
                            >
                              AI Smart Match
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleWithdrawDonation(d.id)}
                            >
                              Withdraw
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {tab === 'forecast' && !forecast && (forecastError
            ? <ErrorState title="Waste forecast unavailable" message={forecastError} onRetry={loadForecast} />
            : <p role="status" className="text-sm text-[#66736A]">Loading waste forecast...</p>)}
          {tab === 'forecast' && forecast && (
            <section className="rounded-3xl bg-white border border-[#E3E9E2] p-6 space-y-5">
              <div>
                <h2 className="section-title text-[#205B32]">AI Food Surplus Prediction</h2>
                <p className="text-xs text-[#66736A] mt-1">{forecast.methodology}</p>
              </div>

              {!forecast.sufficientData ? (
                <div className="rounded-2xl bg-[#FFF8EC] border border-[#F5A623]/50 p-5 flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-[#B45309] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-sm font-bold text-[#172B22]">Insufficient Historical Data</h3>
                    <p className="text-xs text-[#66736A] mt-1">{forecast.limitations}</p>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="rounded-2xl bg-[#FFF8EC] border border-[#E3E9E2] p-4">
                      <p className="text-xs text-[#66736A]">Historical Weekly Avg</p>
                      <p className="text-2xl font-bold text-[#205B32]">{forecast.historicalWeeklyAvgKg} kg</p>
                    </div>
                    <div className="rounded-2xl bg-[#FFF8EC] border border-[#E3E9E2] p-4">
                      <p className="text-xs text-[#66736A]">Data Points Analyzed</p>
                      <p className="text-2xl font-bold text-[#172B22]">{forecast.dataPointsCount}</p>
                    </div>
                    <div className="rounded-2xl bg-[#FFF8EC] border border-[#E3E9E2] p-4">
                      <p className="text-xs text-[#66736A]">Recommended Window</p>
                      <p className="text-sm font-bold text-[#205B32] mt-1">{forecast.recommendedDonationWindow}</p>
                    </div>
                  </div>

                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={forecast.next7DaysForecast}>
                        <XAxis dataKey="day" tick={{ fontSize: 12 }} />
                        <YAxis tick={{ fontSize: 12 }} />
                        <Tooltip />
                        <Bar dataKey="predictedSurplusKg" name="Predicted Surplus (kg)" fill="#205B32" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>

                  {forecast.aiExplanation && (
                    <div className="rounded-2xl bg-[#EAF4E5] border border-[#C9DEC0] p-4 space-y-2 text-sm">
                      <p className="font-bold text-[#205B32]">Gemini Surplus Insights</p>
                      <p className="text-[#172B22]">{forecast.aiExplanation}</p>
                      {forecast.aiRecommendations && forecast.aiRecommendations.length > 0 && (
                        <ul className="list-disc pl-5 text-xs text-[#172B22] space-y-1">
                          {forecast.aiRecommendations.map((rec, i) => (
                            <li key={i}>{rec}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <p className="text-xs text-[#66736A]">
                    <strong>Prediction Limitations:</strong> {forecast.limitations}
                  </p>
                </>
              )}
            </section>
          )}
        </>
      )}

      {/* AI Smart Match Modal */}
      <Modal
        open={Boolean(matchModalDonation)}
        onClose={() => setMatchModalDonation(null)}
        title={matchModalDonation ? `AI Smart Matching: ${matchModalDonation.foodName}` : 'Smart Match'}
        description="Ranked verified receivers using safety-first rules and weighted compatibility."
        maxWidthClass="max-w-2xl"
      >
        {loadingMatches ? (
          <p className="text-sm text-[#66736A]">Calculating safety eligibility and matching scores...</p>
        ) : (
          <div className="space-y-3">
            {matches.map((m) => (
              <div
                key={m.receiverId}
                className={`rounded-2xl border p-4 space-y-2 ${
                  m.safetyEligible ? 'bg-white border-[#C9DEC0]' : 'bg-[#F9FAFB] border-[#E3E9E2] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-[#172B22]">
                      {m.organizationName || m.receiverName}
                    </h3>
                    <p className="text-xs text-[#66736A]">
                      {m.generalLocation} · {m.distanceKm} km (~{m.estimatedTravelMinutes} min) · Req: {m.requiredQuantity}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      m.safetyEligible
                        ? 'bg-[#205B32] text-white'
                        : 'bg-[#FEF2F2] text-[#DC2626]'
                    }`}
                  >
                    {m.safetyEligible ? `Score ${m.score}/100` : 'Safety Ineligible'}
                  </span>
                </div>
                <p className="text-xs text-[#172B22] leading-relaxed">{m.explanation}</p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
