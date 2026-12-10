import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCheck, Trash2, Accessibility, User } from 'lucide-react';
import { useApp } from '@/contexts/AppContext';
import { apiFetch, formatColomboDateTime } from '@/lib/api';
import { SRI_LANKA_CITIES } from '@shared/constants';
import { Button } from '@/components/ui/Button';
import { Checkbox, Input, Select } from '@/components/ui/FormControls';
import { LanguageSelector } from '@/components/ui/LanguageSelector';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/Modal';
import { EmptyState, SuccessBanner } from '@/components/ui/FeedbackStates';
import type { AppNotification } from '@shared/types';

export function NotificationsPage() {
  const { t } = useTranslation();
  const { refreshNotificationsCount } = useApp();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ notifications: AppNotification[] }>('/api/notifications');
      setItems(res.notifications);
      await refreshNotificationsCount();
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const markRead = async (id: string) => {
    await apiFetch(`/api/notifications/${id}/read`, { method: 'POST' });
    load();
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    load();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="page-title text-[#172B22] flex items-center gap-2">
          <Bell className="w-6 h-6 text-[#205B32]" />
          {t('nav.notifications')}
        </h1>
        {items.some((i) => !i.read) && (
          <Button variant="secondary" size="sm" onClick={markAllRead} leftIcon={<CheckCheck className="w-4 h-4" />}>
            Mark all as read
          </Button>
        )}
      </div>

      {loading ? (
        <p className="text-sm text-[#66736A]">{t('common.loading')}</p>
      ) : items.length === 0 ? (
        <EmptyState title="No notifications yet" description="You will receive updates on donations, requests, and deliveries here." />
      ) : (
        <div className="space-y-3">
          {items.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex items-start justify-between gap-4 ${
                n.read ? 'bg-white border-[#E3E9E2]' : 'bg-[#EAF4E5]/60 border-[#C9DEC0]'
              }`}
            >
              <div>
                <h2 className="text-sm font-bold text-[#172B22]">{n.title}</h2>
                <p className="text-sm text-[#66736A] mt-0.5">{n.message}</p>
                <p className="text-xs text-[#66736A] mt-1">{formatColomboDateTime(n.createdAt)}</p>
              </div>
              {!n.read && (
                <Button variant="outline" size="sm" onClick={() => markRead(n.id)}>
                  Mark read
                </Button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function ProfilePage() {
  const { user, refreshUser, logout } = useApp();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState(user?.fullName || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [orgName, setOrgName] = useState(user?.organizationName || '');
  const [city, setCity] = useState(user?.location.city || 'Colombo');
  const [generalArea, setGeneralArea] = useState(user?.location.generalArea || '');
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  if (!user) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    const cityObj = SRI_LANKA_CITIES.find((c) => c.city === city) || SRI_LANKA_CITIES[0];
    try {
      await apiFetch('/api/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          organizationName: orgName,
          location: {
            city: cityObj.city,
            district: cityObj.district,
            generalArea,
            lat: cityObj.lat,
            lng: cityObj.lng,
          },
        }),
      });
      await refreshUser();
      setSavedMsg('Profile updated.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAccount = async () => {
    await apiFetch('/api/auth/me', { method: 'DELETE' });
    logout();
    navigate('/');
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#EAF4E5] text-[#205B32] flex items-center justify-center">
              <User className="w-6 h-6" />
            </div>
            <div>
              <h1 className="page-title text-[#172B22]">{user.fullName}</h1>
              <p className="text-xs text-[#66736A]">{user.email} · Role: {user.role}</p>
            </div>
          </div>
          <StatusBadge status={user.verificationStatus} />
        </div>

        {savedMsg && <SuccessBanner message={savedMsg} onDismiss={() => setSavedMsg(null)} />}

        <form onSubmit={handleSave} className="space-y-4">
          <Input label="Full Name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
          <Input label="Phone Number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="Organization Name" value={orgName} onChange={(e) => setOrgName(e.target.value)} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              options={SRI_LANKA_CITIES.map((c) => ({ value: c.city, label: c.city }))}
            />
            <Input label="General Area" value={generalArea} onChange={(e) => setGeneralArea(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <Button type="submit" variant="primary" loading={saving}>Save Changes</Button>
            <Button
              variant="outline"
              onClick={() => {
                logout();
                navigate('/');
              }}
            >
              Log Out
            </Button>
          </div>
        </form>
      </div>

      <div className="rounded-2xl bg-white border border-[#FECACA] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-bold text-[#DC2626]">Delete Account</h2>
          <p className="text-xs text-[#66736A]">Permanently remove your RePlate profile and personal preferences.</p>
        </div>
        <Button variant="danger" size="sm" leftIcon={<Trash2 className="w-4 h-4" />} onClick={() => setDeleteOpen(true)}>
          Delete Account
        </Button>
      </div>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDeleteAccount}
        title="Confirm Account Deletion"
        message="This permanently removes your RePlate account. Active obligations should be completed or cancelled first."
        confirmLabel="Delete Permanently"
        danger
      />
    </div>
  );
}

export function SettingsPage() {
  const { accessibility, updateAccessibility } = useApp();

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="rounded-3xl bg-white border border-[#E3E9E2] p-6 sm:p-8 space-y-6">
        <h1 className="page-title text-[#172B22] flex items-center gap-2">
          <Accessibility className="w-6 h-6 text-[#205B32]" />
          Language & Accessibility Settings
        </h1>

        <div className="space-y-2">
          <h2 className="text-sm font-semibold text-[#172B22]">Application Language</h2>
          <LanguageSelector compact />
        </div>

        <div className="space-y-4 pt-4 border-t border-[#E3E9E2]">
          <Checkbox
            label="High-contrast mode (enhanced border & text contrast)"
            checked={accessibility.highContrast}
            onChange={(e) => updateAccessibility({ highContrast: e.target.checked })}
          />
          <Checkbox
            label="Reduced motion (minimize animations)"
            checked={accessibility.reducedMotion}
            onChange={(e) => updateAccessibility({ reducedMotion: e.target.checked })}
          />
          <Select
            label="Text Size"
            value={accessibility.fontScale}
            onChange={(e) =>
              updateAccessibility({ fontScale: e.target.value as 'normal' | 'large' | 'xlarge' })
            }
            options={[
              { value: 'normal', label: 'Standard (16px)' },
              { value: 'large', label: 'Large (18px)' },
              { value: 'xlarge', label: 'Extra Large (20px)' },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
