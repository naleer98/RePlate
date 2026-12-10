import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  AlertTriangle,
  Activity,
  Settings,
  CheckCircle2,
  Ban,
  Download,
} from 'lucide-react';
import { apiFetch, formatColomboDateTime } from '@/lib/api';
import { Button } from '@/components/ui/Button';
import { SearchField, Select } from '@/components/ui/FormControls';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { DataTable } from '@/components/ui/DataTable';
import { ConfirmDialog } from '@/components/ui/Modal';
import { ErrorState, SuccessBanner } from '@/components/ui/FeedbackStates';
import type { ActivityLog, Donation, SafetyReport, SystemSettings, UserProfile } from '@shared/types';

interface AdminOverview {
  totalUsers: number;
  totalDonors: number;
  totalReceivers: number;
  totalVolunteers: number;
  pendingVerifications: number;
  activeDonations: number;
  pendingRequests: number;
  completedDeliveries: number;
  openSafetyReports: number;
  aiStatus: { geminiConfigured: boolean; geminiVerified?: boolean; geminiErrorCode?: string; recentCalls: number };
}

interface AIActivityRow {
  id: string;
  userId: string;
  type: string;
  model: string;
  summary: string;
  success: boolean;
  createdAt: string;
}

export function AdminDashboard() {
  const [tab, setTab] = useState<'users' | 'donations' | 'safety' | 'ai' | 'logs' | 'settings'>('users');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [donations, setDonations] = useState<Donation[]>([]);
  const [reports, setReports] = useState<SafetyReport[]>([]);
  const [aiLogs, setAiLogs] = useState<AIActivityRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<ActivityLog[]>([]);
  const [settings, setSettings] = useState<SystemSettings | null>(null);

  const [userSearch, setUserSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('all');
  const [page, setPage] = useState(1);

  const [confirmAction, setConfirmAction] = useState<{
    title: string;
    message: string;
    onConfirm: () => Promise<void>;
  } | null>(null);

  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadAll = async () => {
    setError(null);
    try {
      const [ov, usr, don, rep, ai, logs, cfg] = await Promise.all([
        apiFetch<AdminOverview>('/api/admin/overview'),
        apiFetch<{ users: UserProfile[] }>('/api/admin/users'),
        apiFetch<{ donations: Donation[] }>('/api/donations?includeAll=true'),
        apiFetch<{ reports: SafetyReport[] }>('/api/admin/safety-reports'),
        apiFetch<{ records: AIActivityRow[] }>('/api/admin/ai-activity'),
        apiFetch<{ logs: ActivityLog[] }>('/api/admin/audit-logs'),
        apiFetch<{ settings: SystemSettings }>('/api/admin/settings'),
      ]);
      setOverview(ov);
      setUsers(usr.users);
      setDonations(don.donations);
      setReports(rep.reports);
      setAiLogs(ai.records);
      setAuditLogs(logs.logs);
      setSettings(cfg.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console');
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const updateUserStatus = async (userId: string, verificationStatus: UserProfile['verificationStatus']) => {
    await apiFetch(`/api/admin/users/${userId}`, {
      method: 'PATCH',
      body: JSON.stringify({ verificationStatus }),
    });
    setFeedback(`User status updated to ${verificationStatus}.`);
    await loadAll();
  };

  const resolveReport = async (reportId: string, status: 'resolved' | 'dismissed') => {
    await apiFetch(`/api/admin/safety-reports/${reportId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNotes: `Reviewed by admin (${status})` }),
    });
    setFeedback(`Safety report marked ${status}.`);
    await loadAll();
  };

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== 'all' && u.role !== roleFilter) return false;
    if (userSearch.trim()) {
      const q = userSearch.toLowerCase();
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.organizationName || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="page-title text-[#172B22] flex items-center gap-2">
            <ShieldCheck className="w-7 h-7 text-[#205B32]" />
            RePlate Administration Portal
          </h1>
          <p className="text-sm text-[#66736A]">
            Manage user verifications, food safety governance, AI monitoring, and audit trails.
          </p>
        </div>
        <a href="/api/analytics/export.csv" download="replate-impact-report.csv">
          <Button variant="outline" size="sm" leftIcon={<Download className="w-4 h-4" />}>
            Export Impact CSV
          </Button>
        </a>
      </div>

      {feedback && <SuccessBanner message={feedback} onDismiss={() => setFeedback(null)} />}
      {error && <ErrorState message={error} onRetry={loadAll} />}

      {overview && (
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {[
            { label: 'Total Users', value: overview.totalUsers },
            { label: 'Pending Verifications', value: overview.pendingVerifications },
            { label: 'Active Donations', value: overview.activeDonations },
            { label: 'Open Safety Reports', value: overview.openSafetyReports },
            {
              label: 'Gemini AI Status',
              value: overview.aiStatus.geminiVerified
                ? 'Verified'
                : overview.aiStatus.geminiConfigured
                  ? `Failed (${overview.aiStatus.geminiErrorCode || 'Error'})`
                  : 'Unconfigured',
            },
          ].map((kpi, i) => (
            <div key={i} className="surface-card p-4 min-w-0">
              <p className="text-xs text-[#66736A]">{kpi.label}</p>
              <p className="text-lg sm:text-xl font-bold text-[#205B32] mt-1 break-words">{kpi.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 border-b border-[#E3E9E2] pb-3">
        {[
          { id: 'users' as const, label: 'Users & Verification', Icon: Users },
          { id: 'donations' as const, label: 'Donations Monitor', Icon: ShieldCheck },
          { id: 'safety' as const, label: `Safety Reports (${reports.length})`, Icon: AlertTriangle },
          { id: 'ai' as const, label: 'AI Monitoring', Icon: Activity },
          { id: 'logs' as const, label: 'Audit Logs', Icon: Activity },
          { id: 'settings' as const, label: 'System Settings', Icon: Settings },
        ].map((item) => (
          <Button
            key={item.id}
            variant={tab === item.id ? 'primary' : 'outline'}
            size="sm"
            onClick={() => setTab(item.id)}
            leftIcon={<item.Icon className="w-4 h-4" />}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {tab === 'users' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <SearchField value={userSearch} onChange={setUserSearch} placeholder="Search users by name, email, organization..." className="flex-1 min-w-[240px]" />
            <Select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              options={[
                { value: 'all', label: 'All Roles' },
                { value: 'donor', label: 'Donors' },
                { value: 'receiver', label: 'Receivers' },
                { value: 'volunteer', label: 'Volunteers' },
                { value: 'admin', label: 'Admins' },
              ]}
            />
          </div>

          <DataTable
            data={filteredUsers}
            keyExtractor={(u) => u.id}
            page={page}
            pageSize={8}
            onPageChange={setPage}
            columns={[
              {
                key: 'name',
                header: 'User / Organization',
                render: (u) => (
                  <div>
                    <p className="font-semibold">{u.organizationName || u.fullName}</p>
                    <p className="text-xs text-[#66736A]">{u.email} · {u.location.city}</p>
                  </div>
                ),
              },
              { key: 'role', header: 'Role', render: (u) => <span className="capitalize font-medium">{u.role}</span> },
              { key: 'status', header: 'Verification', render: (u) => <StatusBadge status={u.verificationStatus} /> },
              {
                key: 'actions',
                header: 'Actions',
                render: (u) => (
                  <div className="flex flex-wrap gap-1.5">
                    {u.verificationStatus !== 'verified' && (
                      <Button
                        size="sm"
                        variant="primary"
                        leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        onClick={() =>
                          setConfirmAction({
                            title: 'Verify User',
                            message: `Approve verification for ${u.fullName} (${u.role})?`,
                            onConfirm: () => updateUserStatus(u.id, 'verified'),
                          })
                        }
                      >
                        Verify
                      </Button>
                    )}
                    {u.verificationStatus !== 'suspended' && u.role !== 'admin' && (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Ban className="w-3.5 h-3.5 text-[#DC2626]" />}
                        onClick={() =>
                          setConfirmAction({
                            title: 'Suspend Account',
                            message: `Suspend ${u.fullName}? They will be blocked from signing in.`,
                            onConfirm: () => updateUserStatus(u.id, 'suspended'),
                          })
                        }
                      >
                        Suspend
                      </Button>
                    )}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === 'donations' && (
        <DataTable
          data={donations}
          keyExtractor={(d) => d.id}
          columns={[
            {
              key: 'food',
              header: 'Food Listing',
              render: (d) => (
                <div>
                  <p className="font-semibold">{d.foodName}</p>
                  <p className="text-xs text-[#66736A]">{d.donorOrganization || d.donorName} · {d.location.city}</p>
                </div>
              ),
            },
            { key: 'qty', header: 'Remaining', render: (d) => `${d.remainingQuantity}/${d.totalQuantity} ${d.unit}` },
            { key: 'status', header: 'Status', render: (d) => <StatusBadge status={d.status} /> },
            { key: 'deadline', header: 'Collect By', render: (d) => formatColomboDateTime(d.safety.collectionDeadline) },
          ]}
        />
      )}

      {tab === 'safety' && (
        <DataTable
          data={reports}
          keyExtractor={(r) => r.id}
          columns={[
            {
              key: 'cat',
              header: 'Incident',
              render: (r) => (
                <div>
                  <p className="font-semibold capitalize">{r.category.replace(/_/g, ' ')} ({r.severity})</p>
                  <p className="text-xs text-[#66736A]">{r.description}</p>
                </div>
              ),
            },
            { key: 'reporter', header: 'Reporter', render: (r) => r.reporterName },
            { key: 'status', header: 'Status', render: (r) => <StatusBadge status={r.status} /> },
            {
              key: 'actions',
              header: 'Resolution',
              render: (r) =>
                r.status === 'open' || r.status === 'under_review' ? (
                  <div className="flex gap-1.5">
                    <Button size="sm" variant="primary" onClick={() => resolveReport(r.id, 'resolved')}>Resolve</Button>
                    <Button size="sm" variant="outline" onClick={() => resolveReport(r.id, 'dismissed')}>Dismiss</Button>
                  </div>
                ) : (
                  <span className="text-xs text-[#66736A]">{r.adminNotes || 'Closed'}</span>
                ),
            },
          ]}
        />
      )}

      {tab === 'ai' && (
        <DataTable
          data={aiLogs}
          keyExtractor={(a) => a.id}
          columns={[
            { key: 'type', header: 'AI Capability', render: (a) => <span className="font-semibold">{a.type}</span> },
            { key: 'model', header: 'Model', render: (a) => <code>{a.model}</code> },
            { key: 'summary', header: 'Summary', render: (a) => a.summary },
            { key: 'status', header: 'Result', render: (a) => <StatusBadge status={a.success ? 'completed' : 'flagged'} /> },
            { key: 'time', header: 'Timestamp', render: (a) => formatColomboDateTime(a.createdAt) },
          ]}
        />
      )}

      {tab === 'logs' && (
        <DataTable
          data={auditLogs}
          keyExtractor={(l) => l.id}
          columns={[
            { key: 'action', header: 'Action', render: (l) => <span className="font-semibold">{l.action}</span> },
            { key: 'actor', header: 'Actor', render: (l) => `${l.actorRole} (${l.actorId})` },
            { key: 'details', header: 'Details', render: (l) => l.details },
            { key: 'time', header: 'Time', render: (l) => formatColomboDateTime(l.createdAt) },
          ]}
        />
      )}

      {tab === 'settings' && settings && (
        <div className="surface-card p-6 space-y-4 max-w-xl">
          <h2 className="text-lg font-bold text-[#172B22]">System Governance Settings</h2>
          <p className="text-xs text-[#66736A]">
            Minimum remaining window for standard requests: {settings.safetyRules.minRemainingMinutesForRequest} minutes.
            Minimum remaining window for volunteer delivery: {settings.safetyRules.minRemainingMinutesForVolunteerDelivery} minutes.
          </p>
          <Button
            variant="outline"
            onClick={async () => {
              await apiFetch('/api/admin/settings', {
                method: 'PATCH',
                body: JSON.stringify({ demoModeEnabled: !settings.demoModeEnabled }),
              });
              setFeedback('System demo mode toggled.');
              loadAll();
            }}
          >
            Demo Mode: {settings.demoModeEnabled ? 'Enabled (Click to Disable)' : 'Disabled (Click to Enable)'}
          </Button>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={async () => {
          if (confirmAction) {
            await confirmAction.onConfirm();
            setConfirmAction(null);
          }
        }}
        title={confirmAction?.title || 'Confirm'}
        message={confirmAction?.message || ''}
      />
    </div>
  );
}
